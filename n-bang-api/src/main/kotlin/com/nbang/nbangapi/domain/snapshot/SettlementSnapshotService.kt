package com.nbang.nbangapi.domain.snapshot

import com.nbang.nbangapi.support.error.CoreException
import com.nbang.nbangapi.support.error.ErrorType
import org.springframework.stereotype.Service
import java.security.SecureRandom

@Service
class SettlementSnapshotService(
    private val repository: SettlementSnapshotRepository
) {
    private val random = SecureRandom()

    fun create(payload: String): SettlementSnapshot {
        return repository.save(SettlementSnapshot(code = generateCode(), payload = payload))
    }

    fun findByCode(code: String): SettlementSnapshot {
        return repository.findByCode(code) ?: throw CoreException(ErrorType.SNAPSHOT_NOT_FOUND)
    }

    fun setPaid(code: String, paymentKey: String, paid: Boolean): SettlementSnapshot {
        val snapshot = findByCode(code)
        snapshot.setPaid(paymentKey, paid)
        return repository.save(snapshot)
    }

    private fun generateCode(): String =
        (1..SettlementSnapshot.CODE_LENGTH)
            .map { CODE_CHARS[random.nextInt(CODE_CHARS.length)] }
            .joinToString("")

    companion object {
        private const val CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
    }
}
