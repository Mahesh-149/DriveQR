package com.driveqr.qr.service;

import com.driveqr.qr.client.TransactionClient;
import com.driveqr.qr.dto.RecordTransactionRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

@Component
public class TransactionAuditDispatcher {

    private static final Logger log = LoggerFactory.getLogger(TransactionAuditDispatcher.class);
    private final TransactionClient transactionClient;

    public TransactionAuditDispatcher(TransactionClient transactionClient) {
        this.transactionClient = transactionClient;
    }

    @Async
    public void notifyTransactionCreated(RecordTransactionRequest request) {
        try {
            transactionClient.recordTransaction(request);
            log.info("Logged QR transaction reference {}", request.txnRef());
        } catch (Exception ex) {
            log.error("Failed to asynchronously record transaction {} in transaction-service: {}",
                    request.txnRef(), ex.getMessage());
        }
    }
}
