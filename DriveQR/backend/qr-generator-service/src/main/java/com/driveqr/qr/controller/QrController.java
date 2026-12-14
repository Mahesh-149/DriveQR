package com.driveqr.qr.controller;

import com.driveqr.qr.dto.QrGenerateRequest;
import com.driveqr.qr.dto.QrGenerateResponse;
import com.driveqr.qr.service.QrCodeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/qr")
@Tag(name = "QR Generator", description = "Generate dynamic NPCI-compliant UPI payment QR codes")
public class QrController {

    private final QrCodeService qrCodeService;

    public QrController(QrCodeService qrCodeService) {
        this.qrCodeService = qrCodeService;
    }

    @PostMapping("/generate")
    @Operation(summary = "Generate a Base64 PNG UPI QR code with NPCI metadata and ledger logging")
    public ResponseEntity<QrGenerateResponse> generateQr(@Valid @RequestBody QrGenerateRequest request) {
        return ResponseEntity.ok(qrCodeService.generateQr(request));
    }

    @GetMapping(value = "/image", produces = MediaType.IMAGE_PNG_VALUE)
    @Operation(summary = "Stream a raw PNG UPI QR code image for direct rendering or download")
    public ResponseEntity<byte[]> getQrImage(
            @RequestParam String upiId,
            @RequestParam String payeeName,
            @RequestParam BigDecimal amount,
            @RequestParam(required = false) String note,
            @RequestParam(required = false) String txnRef,
            @RequestParam(required = false, defaultValue = "300") Integer size,
            @RequestParam(required = false, defaultValue = "false") boolean download) {
        byte[] png = qrCodeService.generateRawQrPng(upiId, payeeName, amount, note, txnRef, size);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.IMAGE_PNG);
        if (download) {
            String safeFileName = (txnRef != null && txnRef.matches("^[A-Za-z0-9\\-_]{4,64}$"))
                    ? txnRef + ".png"
                    : "driveqr-payment.png";
            headers.setContentDisposition(ContentDisposition.attachment().filename(safeFileName).build());
        }
        return ResponseEntity.ok().headers(headers).body(png);
    }
}
