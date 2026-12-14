package com.driveqr.qr.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI qrGeneratorOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("DriveQR QR Generator Service API")
                        .version("1.0.0")
                        .description("Stateless ZXing QR generation engine producing NPCI-compliant UPI payment codes"));
    }
}
