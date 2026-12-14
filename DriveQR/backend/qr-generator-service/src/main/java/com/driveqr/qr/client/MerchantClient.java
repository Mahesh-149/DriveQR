package com.driveqr.qr.client;

import com.driveqr.qr.dto.MerchantProfileDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@FeignClient(name = "merchant-service")
public interface MerchantClient {

    @GetMapping("/api/merchants/{id}")
    MerchantProfileDto getMerchantById(@PathVariable("id") Long id);
}
