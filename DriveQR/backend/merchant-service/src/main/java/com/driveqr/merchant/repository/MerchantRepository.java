package com.driveqr.merchant.repository;

import com.driveqr.merchant.entity.MerchantProfile;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MerchantRepository extends JpaRepository<MerchantProfile, Long> {

    Optional<MerchantProfile> findByUpiIdIgnoreCase(String upiId);

    boolean existsByUpiIdIgnoreCase(String upiId);

    List<MerchantProfile> findAllByOrderByCreatedAtDesc();
}
