package com.driveqr.qr.dto;

import java.time.Instant;

public record MerchantProfileDto(
        Long id,
        String payeeName,
        String upiId,
        String defaultNote,
        boolean active,
        Instant createdAt
) {}
