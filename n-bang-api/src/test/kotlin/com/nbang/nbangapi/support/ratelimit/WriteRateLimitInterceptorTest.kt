package com.nbang.nbangapi.support.ratelimit

import com.nbang.nbangapi.support.error.CoreException
import com.nbang.nbangapi.support.error.ErrorType
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.DisplayName
import org.junit.jupiter.api.Test
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse

class WriteRateLimitInterceptorTest {

    private val response = MockHttpServletResponse()

    private fun request(method: String, forwardedFor: String? = null) =
        MockHttpServletRequest(method, "/api/shared/snapshots").apply {
            forwardedFor?.let { addHeader("X-Forwarded-For", it) }
        }

    @Test
    @DisplayName("같은 주소의 쓰기 요청이 한도를 넘으면 429 오류를 낸다")
    fun limitWrites() {
        val interceptor = WriteRateLimitInterceptor(limit = 2)
        val post = { interceptor.preHandle(request("POST", "1.1.1.1"), response, Any()) }

        assertThat(post()).isTrue()
        assertThat(post()).isTrue()
        assertThatThrownBy { post() }
            .isInstanceOf(CoreException::class.java)
            .extracting("errorType").isEqualTo(ErrorType.TOO_MANY_REQUESTS)
    }

    @Test
    @DisplayName("조회 요청과 다른 주소의 요청은 한도에 포함하지 않는다")
    fun readsAndOtherClientsNotLimited() {
        val interceptor = WriteRateLimitInterceptor(limit = 1)
        interceptor.preHandle(request("POST", "1.1.1.1"), response, Any())

        repeat(5) { assertThat(interceptor.preHandle(request("GET", "1.1.1.1"), response, Any())).isTrue() }
        assertThat(interceptor.preHandle(request("POST", "2.2.2.2"), response, Any())).isTrue()
    }

    @Test
    @DisplayName("전달 주소가 여러 개면 프록시가 마지막에 붙인 주소로 센다")
    fun usesLastForwardedAddress() {
        val interceptor = WriteRateLimitInterceptor(limit = 1)
        interceptor.preHandle(request("POST", "9.9.9.9, 1.1.1.1"), response, Any())

        assertThatThrownBy { interceptor.preHandle(request("POST", "8.8.8.8, 1.1.1.1"), response, Any()) }
            .isInstanceOf(CoreException::class.java)
    }
}
