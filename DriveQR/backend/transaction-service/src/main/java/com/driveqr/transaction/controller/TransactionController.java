package com.driveqr.transaction.controller;

import com.driveqr.transaction.dto.CreateTransactionRequest;
import com.driveqr.transaction.dto.TransactionResponse;
import com.driveqr.transaction.dto.TransactionSummaryResponse;
import com.driveqr.transaction.dto.UpdateStatusRequest;
import com.driveqr.transaction.entity.QrTransactionStatus;
import com.driveqr.transaction.service.TransactionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/transactions")
@Tag(name = "Transactions", description = "UPI QR transaction ledger and summary metrics")
public class TransactionController {

    private final TransactionService transactionService;

    public TransactionController(TransactionService transactionService) {
        this.transactionService = transactionService;
    }

    @PostMapping
    @Operation(summary = "Record a newly generated UPI QR transaction")
    public ResponseEntity<TransactionResponse> recordTransaction(
            @Valid @RequestBody CreateTransactionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(transactionService.recordTransaction(request));
    }

    @GetMapping
    @Operation(summary = "Query paginated QR transaction history with optional filters")
    public ResponseEntity<Page<TransactionResponse>> listTransactions(
            @RequestParam(required = false) String upiId,
            @RequestParam(required = false) BigDecimal minAmount,
            @RequestParam(required = false) BigDecimal maxAmount,
            @RequestParam(required = false) QrTransactionStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(transactionService.listTransactions(
                upiId, minAmount, maxAmount, status, fromDate, toDate, page, size
        ));
    }

    @PatchMapping("/{txnRef}/status")
    @Operation(summary = "Update payment status of a generated QR transaction")
    public ResponseEntity<TransactionResponse> updateStatus(
            @PathVariable String txnRef,
            @Valid @RequestBody UpdateStatusRequest request) {
        return ResponseEntity.ok(transactionService.updateStatus(txnRef, request.status()));
    }

    @PostMapping("/{txnRef}/pay")
    @Operation(summary = "Record customer scan-and-pay UPI settlement and UTR in database")
    public ResponseEntity<TransactionResponse> recordCustomerPayment(
            @PathVariable String txnRef,
            @Valid @RequestBody com.driveqr.transaction.dto.RecordPaymentRequest request) {
        return ResponseEntity.ok(transactionService.settlePayment(txnRef, request));
    }

    @GetMapping("/summary")
    @Operation(summary = "Return aggregate counts and INR amount breakdown for all QR transactions")
    public ResponseEntity<TransactionSummaryResponse> getSummary() {
        return ResponseEntity.ok(transactionService.getSummary());
    }
}
