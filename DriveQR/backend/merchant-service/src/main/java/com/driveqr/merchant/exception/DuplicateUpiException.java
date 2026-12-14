package com.driveqr.merchant.exception;

public class DuplicateUpiException extends RuntimeException {
    public DuplicateUpiException(String message) {
        super(message);
    }
}
