package com.driveqr.merchant.service;

import com.driveqr.merchant.dto.CreateMerchantRequest;
import com.driveqr.merchant.dto.MerchantResponse;
import com.driveqr.merchant.entity.MerchantProfile;
import com.driveqr.merchant.exception.DuplicateUpiException;
import com.driveqr.merchant.exception.ResourceNotFoundException;
import com.driveqr.merchant.repository.MerchantRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MerchantService {

    private final MerchantRepository merchantRepository;

    public MerchantService(MerchantRepository merchantRepository) {
        this.merchantRepository = merchantRepository;
    }

    @Transactional
    public MerchantResponse createMerchant(CreateMerchantRequest request) {
        String normalizedUpi = request.upiId().trim().toLowerCase();
        if (merchantRepository.existsByUpiIdIgnoreCase(normalizedUpi)) {
            throw new DuplicateUpiException("A merchant profile with UPI ID '" + normalizedUpi + "' already exists.");
        }

        MerchantProfile profile = new MerchantProfile();
        profile.setPayeeName(request.payeeName().trim());
        profile.setUpiId(normalizedUpi);
        profile.setDefaultNote(request.defaultNote() != null ? request.defaultNote().trim() : null);
        profile.setActive(request.active() == null || request.active());

        MerchantProfile saved = merchantRepository.save(profile);
        return MerchantResponse.fromEntity(saved);
    }

    @Transactional(readOnly = true)
    public List<MerchantResponse> listMerchants() {
        return merchantRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(MerchantResponse::fromEntity)
                .toList();
    }

    @Transactional(readOnly = true)
    public MerchantResponse getMerchantById(Long id) {
        MerchantProfile profile = merchantRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Merchant profile not found for id: " + id));
        return MerchantResponse.fromEntity(profile);
    }

    @Transactional
    public void deleteMerchant(Long id) {
        if (!merchantRepository.existsById(id)) {
            throw new ResourceNotFoundException("Merchant profile not found for id: " + id);
        }
        merchantRepository.deleteById(id);
    }
}
