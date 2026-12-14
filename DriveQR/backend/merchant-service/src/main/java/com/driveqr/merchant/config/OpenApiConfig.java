package com.driveqr.merchant.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI merchantServiceOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("DriveQR Merchant Service API")
                        .version("1.0.0")
                        .description("REST API for managing saved merchant UPI VPA profiles"));
    }
}
