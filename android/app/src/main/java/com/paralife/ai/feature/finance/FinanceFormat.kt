package com.paralife.ai.feature.finance

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale
import kotlin.math.abs

// Long-only formatting — never routes rupiah through Float/Double.
private val rupiahGrouping = DecimalFormat("#,###").apply {
    decimalFormatSymbols = DecimalFormatSymbols(Locale("id", "ID")).apply { groupingSeparator = '.' }
}

fun formatRupiah(amountRupiah: Long): String = "Rp${rupiahGrouping.format(abs(amountRupiah))}"

fun formatSignedRupiah(amountRupiah: Long): String {
    val magnitude = "Rp${rupiahGrouping.format(abs(amountRupiah))}"
    return when {
        amountRupiah < 0 -> "-$magnitude"
        amountRupiah > 0 -> "+$magnitude"
        else -> magnitude
    }
}
