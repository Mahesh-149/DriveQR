package com.driveqr.qr.client;

import com.driveqr.qr.dto.RecordTransactionRequest;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@FeignClient(name = "transaction-service")
public interface TransactionClient {

    @PostMapping("/api/transactions")
    void recordTransaction(@RequestBody RecordTransactionRequest request);
}
