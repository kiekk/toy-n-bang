package com.nbang.nbangapi.domain.snapshot

import com.nbang.nbangapi.domain.common.BaseEntity
import com.nbang.nbangapi.support.error.CoreException
import com.nbang.nbangapi.support.error.ErrorType
import jakarta.persistence.*

/**
 * 로그인 없이 공유하는 정산 스냅샷.
 * 정산 내용(payload)은 프론트가 만든 문자열을 그대로 보관하고, 서버는 해석하지 않는다.
 */
@Entity
@Table(name = "settlement_snapshots")
class SettlementSnapshot(
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null,

    @Column(nullable = false, unique = true, updatable = false, length = CODE_LENGTH)
    val code: String,

    @Column(nullable = false, updatable = false, columnDefinition = "TEXT")
    val payload: String,
) : BaseEntity() {

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "settlement_snapshot_payments", joinColumns = [JoinColumn(name = "snapshot_id")])
    @Column(name = "payment_key", nullable = false, length = 16)
    private val _paidKeys: MutableSet<String> = mutableSetOf()

    val paidKeys: Set<String>
        get() = _paidKeys.toSortedSet()

    init {
        if (!PAYLOAD_PATTERN.matches(payload)) {
            throw CoreException(ErrorType.BAD_REQUEST, "정산 내용의 형식이 올바르지 않습니다.")
        }
    }

    /** 송금 항목을 보냄/안 보냄으로 표시한다. key는 "보내는 사람 번호-받는 사람 번호" */
    fun setPaid(key: String, paid: Boolean) {
        if (!PAYMENT_KEY_PATTERN.matches(key)) {
            throw CoreException(ErrorType.BAD_REQUEST, "송금 항목의 형식이 올바르지 않습니다.")
        }
        if (!paid) {
            _paidKeys.remove(key)
            return
        }
        if (key !in _paidKeys && _paidKeys.size >= MAX_PAYMENTS) {
            throw CoreException(ErrorType.BAD_REQUEST, "송금 항목이 너무 많습니다.")
        }
        _paidKeys.add(key)
    }

    companion object {
        const val CODE_LENGTH = 10
        const val MAX_PAYLOAD_LENGTH = 20_000
        const val MAX_PAYMENTS = 200
        private val PAYLOAD_PATTERN = Regex("^(c1|u1)\\.[A-Za-z0-9_-]{1,$MAX_PAYLOAD_LENGTH}$")
        private val PAYMENT_KEY_PATTERN = Regex("^\\d{1,3}-\\d{1,3}$")
    }
}
