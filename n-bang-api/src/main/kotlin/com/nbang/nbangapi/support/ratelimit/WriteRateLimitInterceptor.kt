package com.nbang.nbangapi.support.ratelimit

import com.nbang.nbangapi.support.error.CoreException
import com.nbang.nbangapi.support.error.ErrorType
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Component
import org.springframework.web.servlet.HandlerInterceptor
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/** 로그인 없는 쓰기 요청을 IP별로 1분 단위로 제한한다. 서버가 1대라 메모리에서 센다. */
@Component
class WriteRateLimitInterceptor(
    @Value("\${app.rate-limit.writes-per-minute:20}") private val limit: Int
) : HandlerInterceptor {
    private val counts = ConcurrentHashMap<String, AtomicInteger>()

    @Volatile
    private var windowStart = System.currentTimeMillis()

    override fun preHandle(request: HttpServletRequest, response: HttpServletResponse, handler: Any): Boolean {
        if (request.method == "GET" || request.method == "OPTIONS") return true

        val now = System.currentTimeMillis()
        if (now - windowStart >= WINDOW_MILLIS) {
            counts.clear()
            windowStart = now
        }
        if (counts.computeIfAbsent(clientIp(request)) { AtomicInteger() }.incrementAndGet() > limit) {
            throw CoreException(ErrorType.TOO_MANY_REQUESTS)
        }
        return true
    }

    // 앞단 프록시가 마지막에 붙인 주소만 믿는다 (앞쪽 값은 요청자가 꾸밀 수 있음)
    private fun clientIp(request: HttpServletRequest): String =
        request.getHeader("X-Forwarded-For")?.substringAfterLast(",")?.trim()?.takeIf { it.isNotEmpty() }
            ?: request.remoteAddr

    companion object {
        private const val WINDOW_MILLIS = 60_000L
    }
}
