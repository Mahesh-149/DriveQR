package com.driveqr.qr.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record QrGenerateResponse(
        String txnRef,
        String upiId,
        String payeeName,
        BigDecimal amount,
        String formattedAmount,
        String currency,
        String note,
        String upiUri,
        int size,
        String qrImageBase64,
        Instant createdAt
) {}
