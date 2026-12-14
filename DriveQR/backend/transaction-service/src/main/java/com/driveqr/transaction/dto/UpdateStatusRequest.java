package com.driveqr.transaction.dto;

import com.driveqr.transaction.entity.QrTransactionStatus;
import jakarta.validation.constraints.NotNull;

public record UpdateStatusRequest(
        @NotNull(message = "Status is required")
        QrTransactionStatus status
) {}
