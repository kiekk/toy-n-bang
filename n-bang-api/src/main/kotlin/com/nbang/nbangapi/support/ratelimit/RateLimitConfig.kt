package com.nbang.nbangapi.support.ratelimit

import org.springframework.context.annotation.Configuration
import org.springframework.web.servlet.config.annotation.InterceptorRegistry
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer

@Configuration
class RateLimitConfig(
    private val writeRateLimitInterceptor: WriteRateLimitInterceptor
) : WebMvcConfigurer {
    override fun addInterceptors(registry: InterceptorRegistry) {
        registry.addInterceptor(writeRateLimitInterceptor).addPathPatterns("/api/shared/snapshots/**")
    }
}
