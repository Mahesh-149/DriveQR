package com.driveqr.transaction.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RecordPaymentRequest(
        @NotBlank(message = "Customer name is required")
        @Size(min = 2, max = 120, message = "Customer name must be between 2 and 120 characters")
        String payerName,

        @NotBlank(message = "Customer UPI ID is required")
        @Pattern(
                regexp = "^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$",
                message = "Invalid customer UPI ID format"
        )
        String payerUpiId,

        @NotBlank(message = "UTR reference number is required")
        @Pattern(
                regexp = "^[A-Za-z0-9\\-]{6,36}$",
                message = "UTR must be 6 to 36 alphanumeric characters"
        )
        String utrNumber
) {}
