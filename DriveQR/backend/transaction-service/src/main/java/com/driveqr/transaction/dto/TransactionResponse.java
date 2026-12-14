package com.driveqr.transaction.dto;

import com.driveqr.transaction.entity.QrTransaction;
import com.driveqr.transaction.entity.QrTransactionStatus;
import java.math.BigDecimal;
import java.time.Instant;

public record TransactionResponse(
        Long id,
        String txnRef,
        String upiId,
        String payeeName,
        BigDecimal amount,
        String currency,
        String note,
        String upiUri,
        QrTransactionStatus status,
        String payerName,
        String payerUpiId,
        String utrNumber,
        Instant paidAt,
        Instant createdAt
) {
    public static TransactionResponse fromEntity(QrTransaction entity) {
        return new TransactionResponse(
                entity.getId(),
                entity.getTxnRef(),
                entity.getUpiId(),
                entity.getPayeeName(),
                entity.getAmount(),
                entity.getCurrency(),
                entity.getNote(),
                entity.getUpiUri(),
                entity.getStatus(),
                entity.getPayerName(),
                entity.getPayerUpiId(),
                entity.getUtrNumber(),
                entity.getPaidAt(),
                entity.getCreatedAt()
        );
    }
}
