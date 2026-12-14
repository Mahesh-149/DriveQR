package com.driveqr.transaction.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI transactionServiceOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("DriveQR Transaction Service API")
                        .version("1.0.0")
                        .description("Ledger API for tracking generated UPI QR codes and payment settlements"));
    }
}
