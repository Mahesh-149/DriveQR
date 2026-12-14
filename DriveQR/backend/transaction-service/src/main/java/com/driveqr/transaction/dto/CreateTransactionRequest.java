package com.driveqr.transaction.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreateTransactionRequest(
        @NotBlank(message = "Transaction reference is required")
        @Size(max = 64)
        String txnRef,

        @NotBlank(message = "UPI ID is required")
        @Pattern(regexp = "^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$", message = "Invalid UPI ID format")
        String upiId,

        @NotBlank(message = "Payee name is required")
        @Size(max = 120)
        String payeeName,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01")
        @DecimalMax(value = "100000.00")
        BigDecimal amount,

        @Size(max = 8)
        String currency,

        @Size(max = 160)
        String note,

        @NotBlank(message = "UPI URI is required")
        @Size(max = 1024)
        String upiUri
) {}
