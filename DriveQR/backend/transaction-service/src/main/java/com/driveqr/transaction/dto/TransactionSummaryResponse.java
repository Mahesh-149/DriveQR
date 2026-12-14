package com.driveqr.transaction.dto;

import java.math.BigDecimal;

public record TransactionSummaryResponse(
        long totalGenerated,
        long totalMarkedPaid,
        long totalExpired,
        long totalPending,
        BigDecimal totalAmountGenerated,
        BigDecimal totalAmountPaid,
        BigDecimal totalAmountPending
) {}
