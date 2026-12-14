package com.driveqr.qr.dto;

import java.math.BigDecimal;

public record RecordTransactionRequest(
        String txnRef,
        String upiId,
        String payeeName,
        BigDecimal amount,
        String currency,
        String note,
        String upiUri
) {}
