package com.driveqr.transaction.repository;

import com.driveqr.transaction.entity.QrTransaction;
import com.driveqr.transaction.entity.QrTransactionStatus;
import java.math.BigDecimal;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface QrTransactionRepository
        extends JpaRepository<QrTransaction, Long>, JpaSpecificationExecutor<QrTransaction> {

    Optional<QrTransaction> findByTxnRef(String txnRef);

    long countByStatus(QrTransactionStatus status);

    @Query("SELECT COALESCE(SUM(t.amount), 0) FROM QrTransaction t")
    BigDecimal sumTotalAmount();

    @Query("SELECT COALESCE(SUM(t.amount), 0) FROM QrTransaction t WHERE t.status = :status")
    BigDecimal sumAmountByStatus(@Param("status") QrTransactionStatus status);
}
