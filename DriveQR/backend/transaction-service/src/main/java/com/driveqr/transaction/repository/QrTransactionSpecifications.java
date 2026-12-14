package com.driveqr.transaction.repository;

import com.driveqr.transaction.entity.QrTransaction;
import com.driveqr.transaction.entity.QrTransactionStatus;
import jakarta.persistence.criteria.Predicate;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

public final class QrTransactionSpecifications {

    private QrTransactionSpecifications() {}

    public static Specification<QrTransaction> withFilters(
            String upiId,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            QrTransactionStatus status,
            Instant fromDate,
            Instant toDate) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (upiId != null && !upiId.isBlank()) {
                predicates.add(cb.like(cb.lower(root.get("upiId")), "%" + upiId.trim().toLowerCase() + "%"));
            }
            if (minAmount != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("amount"), minAmount));
            }
            if (maxAmount != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("amount"), maxAmount));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (fromDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), fromDate));
            }
            if (toDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), toDate));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
