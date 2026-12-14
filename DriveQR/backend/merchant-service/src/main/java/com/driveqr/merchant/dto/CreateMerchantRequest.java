package com.driveqr.merchant.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateMerchantRequest(
        @NotBlank(message = "Payee name is required")
        @Size(min = 2, max = 120, message = "Payee name must be between 2 and 120 characters")
        String payeeName,

        @NotBlank(message = "UPI ID is required")
        @Pattern(
                regexp = "^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$",
                message = "Invalid UPI ID format (expected format like merchant@bank)"
        )
        String upiId,

        @Size(max = 160, message = "Default note cannot exceed 160 characters")
        String defaultNote,

        Boolean active
) {}
