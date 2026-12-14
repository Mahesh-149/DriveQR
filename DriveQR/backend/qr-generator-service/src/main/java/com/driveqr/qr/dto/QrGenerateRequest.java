package com.driveqr.qr.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record QrGenerateRequest(
        Long merchantId,

        @Pattern(
                regexp = "^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$",
                message = "Invalid UPI ID format (expected format like merchant@bank)"
        )
        String upiId,

        @Size(min = 2, max = 120, message = "Payee name must be between 2 and 120 characters")
        String payeeName,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "0.01", inclusive = true, message = "Amount must be greater than 0")
        @DecimalMax(value = "100000.00", inclusive = true, message = "Amount cannot exceed ₹1,00,000.00")
        BigDecimal amount,

        @Size(max = 160, message = "Transaction note cannot exceed 160 characters")
        String note,

        @Min(value = 150, message = "QR size must be at least 150px")
        @Max(value = 1000, message = "QR size cannot exceed 1000px")
        Integer size
) {}
