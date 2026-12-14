package com.driveqr.qr.service;

import com.driveqr.qr.client.MerchantClient;
import com.driveqr.qr.dto.MerchantProfileDto;
import com.driveqr.qr.dto.QrGenerateRequest;
import com.driveqr.qr.dto.QrGenerateResponse;
import com.driveqr.qr.dto.RecordTransactionRequest;
import com.driveqr.qr.exception.QrGenerationException;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.EnumMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

@Service
public class QrCodeService {

    private static final Pattern UPI_REGEX = Pattern.compile("^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$");
    private static final BigDecimal MAX_AMOUNT = new BigDecimal("100000.00");
    private static final int DEFAULT_QR_SIZE = 300;
    private static final String CURRENCY_INR = "INR";

    private final MerchantClient merchantClient;
    private final TransactionAuditDispatcher auditDispatcher;

    public QrCodeService(MerchantClient merchantClient, TransactionAuditDispatcher auditDispatcher) {
        this.merchantClient = merchantClient;
        this.auditDispatcher = auditDispatcher;
    }

    public QrGenerateResponse generateQr(QrGenerateRequest request) {
        ResolvedPayee payee = resolvePayee(request);
        BigDecimal normalizedAmount = validateAndScaleAmount(request.amount());
        int qrSize = resolveSize(request.size());
        String txnRef = generateTransactionRef();
        String note = resolveNote(request.note(), payee.defaultNote());
        String upiUri = buildNpciUpiUri(payee.upiId(), payee.payeeName(), normalizedAmount, txnRef, note);

        byte[] pngBytes = renderQrPng(upiUri, qrSize);
        String base64Png = "data:image/png;base64," + Base64.getEncoder().encodeToString(pngBytes);

        auditDispatcher.notifyTransactionCreated(new RecordTransactionRequest(
                txnRef,
                payee.upiId(),
                payee.payeeName(),
                normalizedAmount,
                CURRENCY_INR,
                note,
                upiUri
        ));

        return new QrGenerateResponse(
                txnRef,
                payee.upiId(),
                payee.payeeName(),
                normalizedAmount,
                normalizedAmount.toPlainString(),
                CURRENCY_INR,
                note,
                upiUri,
                qrSize,
                base64Png,
                Instant.now()
        );
    }

    public byte[] generateRawQrPng(
            String upiId,
            String payeeName,
            BigDecimal amount,
            String note,
            String txnRef,
            Integer size) {
        if (upiId == null || !UPI_REGEX.matcher(upiId.trim()).matches()) {
            throw new IllegalArgumentException("Invalid UPI ID format.");
        }
        if (payeeName == null || payeeName.trim().length() < 2) {
            throw new IllegalArgumentException("Payee name must be at least 2 characters.");
        }

        BigDecimal normalizedAmount = validateAndScaleAmount(amount);
        int qrSize = resolveSize(size);
        String effectiveTxnRef = (txnRef != null && !txnRef.isBlank()) ? txnRef.trim() : generateTransactionRef();
        String effectiveNote = (note != null && !note.isBlank()) ? note.trim() : "Payment via DriveQR";

        String upiUri = buildNpciUpiUri(
                upiId.trim().toLowerCase(),
                payeeName.trim(),
                normalizedAmount,
                effectiveTxnRef,
                effectiveNote
        );
        return renderQrPng(upiUri, qrSize);
    }

    private ResolvedPayee resolvePayee(QrGenerateRequest request) {
        if (request.merchantId() != null) {
            MerchantProfileDto merchant = merchantClient.getMerchantById(request.merchantId());
            if (merchant == null || !merchant.active()) {
                throw new IllegalArgumentException("Merchant profile is unavailable or inactive.");
            }
            return new ResolvedPayee(merchant.upiId(), merchant.payeeName(), merchant.defaultNote());
        }

        if (request.upiId() == null || !UPI_REGEX.matcher(request.upiId().trim()).matches()) {
            throw new IllegalArgumentException("Valid UPI ID or merchantId is required.");
        }
        if (request.payeeName() == null || request.payeeName().trim().length() < 2) {
            throw new IllegalArgumentException("Payee name is required when merchantId is not provided.");
        }
        return new ResolvedPayee(request.upiId().trim().toLowerCase(), request.payeeName().trim(), null);
    }

    private BigDecimal validateAndScaleAmount(BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0 || amount.compareTo(MAX_AMOUNT) > 0) {
            throw new IllegalArgumentException("Amount must be greater than 0 and at most 100000.00 INR.");
        }
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    private int resolveSize(Integer size) {
        if (size == null) {
            return DEFAULT_QR_SIZE;
        }
        if (size < 150 || size > 1000) {
            throw new IllegalArgumentException("QR image size must be between 150 and 1000 pixels.");
        }
        return size;
    }

    private String resolveNote(String requestNote, String defaultNote) {
        if (requestNote != null && !requestNote.isBlank()) {
            return requestNote.trim();
        }
        if (defaultNote != null && !defaultNote.isBlank()) {
            return defaultNote.trim();
        }
        return "Payment via DriveQR";
    }

    private String generateTransactionRef() {
        String shortUuid = UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
        return "DQR-" + System.currentTimeMillis() + "-" + shortUuid;
    }

    public String buildNpciUpiUri(
            String upiId,
            String payeeName,
            BigDecimal formattedAmount,
            String txnRef,
            String note) {
        String encodedPayee = encodeParam(payeeName);
        String encodedNote = encodeParam(note);
        String encodedRef = encodeParam(txnRef);

        return "upi://pay?pa=" + upiId
                + "&pn=" + encodedPayee
                + "&am=" + formattedAmount.toPlainString()
                + "&cu=" + CURRENCY_INR
                + "&tr=" + encodedRef
                + "&tn=" + encodedNote;
    }

    private String encodeParam(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private byte[] renderQrPng(String content, int size) {
        try {
            Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
            hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M);
            hints.put(EncodeHintType.CHARACTER_SET, StandardCharsets.UTF_8.name());
            hints.put(EncodeHintType.MARGIN, 2);

            QRCodeWriter writer = new QRCodeWriter();
            BitMatrix bitMatrix = writer.encode(content, BarcodeFormat.QR_CODE, size, size, hints);

            ByteArrayOutputStream outputStream = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(bitMatrix, "PNG", outputStream);
            return outputStream.toByteArray();
        } catch (WriterException | IOException ex) {
            throw new QrGenerationException("Unable to generate QR code PNG image", ex);
        }
    }

    private record ResolvedPayee(String upiId, String payeeName, String defaultNote) {}
}
