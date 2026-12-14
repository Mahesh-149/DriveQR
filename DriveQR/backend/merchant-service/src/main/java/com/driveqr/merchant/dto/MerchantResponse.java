package com.driveqr.merchant.dto;

import com.driveqr.merchant.entity.MerchantProfile;
import java.time.Instant;

public record MerchantResponse(
        Long id,
        String payeeName,
        String upiId,
        String defaultNote,
        boolean active,
        Instant createdAt
) {
    public static MerchantResponse fromEntity(MerchantProfile entity) {
        return new MerchantResponse(
                entity.getId(),
                entity.getPayeeName(),
                entity.getUpiId(),
                entity.getDefaultNote(),
                entity.isActive(),
                entity.getCreatedAt()
        );
    }
}
