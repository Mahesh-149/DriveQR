package com.driveqr.transaction.service;

import com.driveqr.transaction.dto.CreateTransactionRequest;
import com.driveqr.transaction.dto.TransactionResponse;
import com.driveqr.transaction.dto.TransactionSummaryResponse;
import com.driveqr.transaction.entity.QrTransaction;
import com.driveqr.transaction.entity.QrTransactionStatus;
import com.driveqr.transaction.exception.TransactionNotFoundException;
import com.driveqr.transaction.repository.QrTransactionRepository;
import com.driveqr.transaction.repository.QrTransactionSpecifications;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TransactionService {

    private final QrTransactionRepository repository;

    public TransactionService(QrTransactionRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public TransactionResponse recordTransaction(CreateTransactionRequest request) {
        QrTransaction existing = repository.findByTxnRef(request.txnRef().trim()).orElse(null);
        if (existing != null) {
            return TransactionResponse.fromEntity(existing);
        }

        QrTransaction txn = new QrTransaction();
        txn.setTxnRef(request.txnRef().trim());
        txn.setUpiId(request.upiId().trim().toLowerCase());
        txn.setPayeeName(request.payeeName().trim());
        txn.setAmount(request.amount().setScale(2, RoundingMode.HALF_UP));
        txn.setCurrency(request.currency() != null && !request.currency().isBlank() ? request.currency().trim() : "INR");
        txn.setNote(request.note() != null ? request.note().trim() : null);
        txn.setUpiUri(request.upiUri().trim());
        txn.setStatus(QrTransactionStatus.GENERATED);

        return TransactionResponse.fromEntity(repository.save(txn));
    }

    @Transactional(readOnly = true)
    public Page<TransactionResponse> listTransactions(
            String upiId,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            QrTransactionStatus status,
            Instant fromDate,
            Instant toDate,
            int page,
            int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"));

        Specification<QrTransaction> spec = QrTransactionSpecifications.withFilters(
                upiId, minAmount, maxAmount, status, fromDate, toDate
        );
        return repository.findAll(spec, pageable).map(TransactionResponse::fromEntity);
    }

    @Transactional
    public TransactionResponse updateStatus(String txnRef, QrTransactionStatus newStatus) {
        QrTransaction txn = repository.findByTxnRef(txnRef)
                .orElseThrow(() -> new TransactionNotFoundException("Transaction not found: " + txnRef));
        txn.setStatus(newStatus);
        return TransactionResponse.fromEntity(repository.save(txn));
    }

    @Transactional
    public TransactionResponse settlePayment(
            String txnRef, com.driveqr.transaction.dto.RecordPaymentRequest request) {
        QrTransaction txn = repository.findByTxnRef(txnRef)
                .orElseThrow(() -> new TransactionNotFoundException("Transaction not found: " + txnRef));
        if (txn.getStatus() != QrTransactionStatus.GENERATED) {
            throw new IllegalStateException("Transaction " + txnRef + " is already " + txn.getStatus());
        }
        txn.setPayerName(request.payerName().trim());
        txn.setPayerUpiId(request.payerUpiId().trim().toLowerCase());
        txn.setUtrNumber(request.utrNumber().trim().toUpperCase());
        txn.setPaidAt(Instant.now());
        txn.setStatus(QrTransactionStatus.MARKED_PAID);
        return TransactionResponse.fromEntity(repository.save(txn));
    }

    @Transactional(readOnly = true)
    public TransactionSummaryResponse getSummary() {
        long totalGenerated = repository.count();
        long totalMarkedPaid = repository.countByStatus(QrTransactionStatus.MARKED_PAID);
        long totalExpired = repository.countByStatus(QrTransactionStatus.EXPIRED);
        long totalPending = repository.countByStatus(QrTransactionStatus.GENERATED);

        BigDecimal totalAmountGenerated = safeScale(repository.sumTotalAmount());
        BigDecimal totalAmountPaid = safeScale(repository.sumAmountByStatus(QrTransactionStatus.MARKED_PAID));
        BigDecimal totalAmountPending = safeScale(repository.sumAmountByStatus(QrTransactionStatus.GENERATED));

        return new TransactionSummaryResponse(
                totalGenerated,
                totalMarkedPaid,
                totalExpired,
                totalPending,
                totalAmountGenerated,
                totalAmountPaid,
                totalAmountPending
        );
    }

    private BigDecimal safeScale(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value).setScale(2, RoundingMode.HALF_UP);
    }
}
