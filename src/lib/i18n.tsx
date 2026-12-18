import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { matchLang, type Lang } from './langs'

export { LANGS, matchLang, type Lang } from './langs'

export const LANG_LABEL: Record<Lang, string> = {
  id: 'ID',
  en: 'EN',
  ms: 'MS',
  vi: 'VI',
  th: 'TH',
  zh: 'ZH',
  ja: 'JA',
  ko: 'KO',
  es: 'ES',
  ar: 'AR',
  pt: 'PT',
  hi: 'HI',
}

export const DETECTED_BADGE: Record<Lang, string> = {
  id: 'Terdeteksi',
  en: 'Detected',
  ms: 'Dikesan',
  vi: 'Đã thấy',
  th: 'พบแล้ว',
  zh: '已检测',
  ja: '検出',
  ko: '감지됨',
  es: 'Detectada',
  ar: 'موجودة',
  pt: 'Detetada',
  hi: 'मिला',
}

const en = {
  'nav.swap': 'Swap',
  'nav.perp': 'Perp',
  'nav.pool': 'Pool',
  'nav.staking': 'Staking',
  'nav.portfolio': 'Portfolio',
  connect: 'Connect',
  watching: 'Watching',
  network: 'BSC (BEP20)',
  wrongNetwork: 'Wrong network',
  switch: 'Switch',
  'mode.fixed': 'Fixed Swap ITLG/USDT',
  'mode.dex': 'BSC DEX',
  'desk.title': 'Fixed Swap',
  'desk.switchDirection': 'Switch ITLG and USDT direction',
  'desk.itlgToUsdt': 'ITLG → USDT',
  'desk.usdtToItlg': 'USDT → ITLG',
  'desk.rate': 'Rate: 1 ITLG = {rate} USDT (Fixed price)',
  'desk.inverse': '1 USDT = {amount} ITLG',
  'desk.pay': 'You pay',
  'desk.receive': 'You receive',
  'desk.itlgWallet': 'InterLink / ITLG wallet address',
  'desk.usdtWallet': 'USDT (BEP20) wallet address',
  'desk.swap': 'Swap',
  'desk.connectInterlink': 'Connect your InterLink wallet',
  'desk.connectWallet': 'Connect your wallet',
  'desk.cekSwap': 'Cek Swap',
  'desk.sendItlg': 'Send ITLG from your own InterLink wallet. InterlinkSwap cannot pull ITLG from your wallet.',
  'desk.itlgNotReady': 'The desk is not ready for ITLG.',
  'desk.swapBusy': 'Waiting for the wallet…',
  'desk.notReady': 'The desk is not open yet.',
  'desk.processing': 'Swap is being processed',
  'desk.badge': 'Processing',
  'desk.yourReceive': 'Your receiving wallet',
  'desk.nonCustodial':
    'You send from your own wallet and sign there. InterlinkSwap never holds funds and never asks for a seed phrase, mnemonic, or private key.',
  'desk.orders': 'Your desk orders',
  footer:
    'Non-custodial. The fixed desk records ITLG and USDT orders at the published rate. BSC DEX swaps execute on PancakeSwap V2 router {router} and factory {factory}. InterlinkSwap never holds funds and never asks for a seed phrase or private key.',
  'banner.wrong': 'This wallet is on chain {chain}. Swaps execute on BNB Smart Chain (chain ID 56).',
  'modal.title': 'Connect wallet',
  'modal.lead': 'Non-custodial. InterlinkSwap never asks for a seed phrase, mnemonic, or private key.',
  'modal.signing': 'Signing wallet',
  'modal.disconnect': 'Disconnect',
  'modal.watching': 'Watching public address',
  'modal.stop': 'Stop watching',
  'modal.waiting': 'Waiting for the wallet…',
  'modal.detected': 'Detected in this browser',
  'modal.itlxHint': 'InterLink / ITLX is not injected — paste its public address below',
  'modal.notDetected': 'Not detected in this browser',
  'modal.other': 'No injected wallet found — paste a public address below',
  'modal.addressTitle': 'Enter Public Wallet Address (ITLX / BEP20)',
  'modal.addressHelp':
    'Watch / recipient mode. Paste a public address only. This reads on-chain balances and portfolio, and can be set as the swap recipient. It cannot sign or move funds. InterlinkSwap never asks for a seed phrase, mnemonic, or private key.',
  'modal.use': 'Use this address',
  'modal.current': 'Current watch',
  'modal.aria': 'Public wallet address',
  'lang.label': 'Language',
}

export type MessageKey = keyof typeof en

const id: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'Portofolio',
  connect: 'Hubungkan',
  watching: 'Melihat',
  wrongNetwork: 'Jaringan salah',
  switch: 'Ganti',
  'mode.fixed': 'Swap Tetap ITLG/USDT',
  'desk.title': 'Swap Tetap',
  'desk.switchDirection': 'Tukar arah ITLG dan USDT',
  'desk.rate': 'Rate: 1 ITLG = {rate} USDT (Harga tetap)',
  'desk.pay': 'Anda bayar',
  'desk.receive': 'Anda terima',
  'desk.itlgWallet': 'Alamat dompet InterLink / ITLG',
  'desk.usdtWallet': 'Alamat dompet USDT (BEP20)',
  'desk.connectInterlink': 'Sambungkan dompet InterLink Anda',
  'desk.connectWallet': 'Sambungkan dompet Anda',
  'desk.cekSwap': 'Cek Swap',
  'desk.sendItlg': 'Kirim ITLG dari dompet InterLink Anda sendiri. InterlinkSwap tidak dapat menarik ITLG dari dompet Anda.',
  'desk.itlgNotReady': 'Meja belum siap untuk ITLG.',
  'desk.swapBusy': 'Menunggu dompet…',
  'desk.notReady': 'Meja swap belum dibuka.',
  'desk.processing': 'Swap sedang diproses',
  'desk.badge': 'Sedang diproses',
  'desk.yourReceive': 'Dompet penerima Anda',
  'desk.nonCustodial':
    'Anda mengirim dari dompet sendiri dan menandatangani di sana. InterlinkSwap tidak menyimpan dana dan tidak pernah meminta seed phrase, mnemonic, atau private key.',
  'desk.orders': 'Pesanan meja Anda',
  footer:
    'Non-kustodian. Meja tetap mencatat pesanan ITLG dan USDT pada harga yang dipublikasikan. Swap BSC DEX dijalankan di router PancakeSwap V2 {router} dan factory {factory}. InterlinkSwap tidak menyimpan dana dan tidak pernah meminta seed phrase atau private key.',
  'banner.wrong': 'Dompet ini di chain {chain}. Swap dijalankan di BNB Smart Chain (chain ID 56).',
  'modal.title': 'Hubungkan dompet',
  'modal.lead': 'Non-kustodian. InterlinkSwap tidak pernah meminta seed phrase, mnemonic, atau private key.',
  'modal.signing': 'Dompet penandatangan',
  'modal.disconnect': 'Putuskan',
  'modal.watching': 'Melihat alamat publik',
  'modal.stop': 'Berhenti melihat',
  'modal.waiting': 'Menunggu dompet…',
  'modal.detected': 'Terdeteksi di browser ini',
  'modal.itlxHint': 'InterLink / ITLX tidak terdeteksi — tempel alamat publik di bawah',
  'modal.notDetected': 'Tidak terdeteksi di browser ini',
  'modal.other': 'Tidak ada dompet yang terpasang — tempel alamat publik di bawah',
  'modal.addressTitle': 'Masukkan Alamat Dompet Publik (ITLX / BEP20)',
  'modal.addressHelp':
    'Mode lihat / penerima. Tempel alamat publik saja. Ini membaca saldo dan portofolio on-chain, dan bisa dipakai sebagai penerima swap. Alamat ini tidak bisa menandatangani atau memindahkan dana. InterlinkSwap tidak pernah meminta seed phrase, mnemonic, atau private key.',
  'modal.use': 'Gunakan alamat ini',
  'modal.current': 'Alamat yang dilihat',
  'modal.aria': 'Alamat dompet publik',
  'lang.label': 'Bahasa',
}

const ms: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'Portfolio',
  connect: 'Sambung',
  watching: 'Melihat',
  wrongNetwork: 'Rangkaian salah',
  switch: 'Tukar',
  'mode.fixed': 'Swap Tetap ITLG/USDT',
  'desk.title': 'Swap Tetap',
  'desk.switchDirection': 'Tukar arah ITLG dan USDT',
  'desk.rate': 'Kadar: 1 ITLG = {rate} USDT (Harga tetap)',
  'desk.pay': 'Anda bayar',
  'desk.receive': 'Anda terima',
  'desk.itlgWallet': 'Alamat dompet InterLink / ITLG',
  'desk.usdtWallet': 'Alamat dompet USDT (BEP20)',
  'desk.connectInterlink': 'Sambungkan dompet InterLink anda',
  'desk.connectWallet': 'Sambungkan dompet anda',
  'desk.swapBusy': 'Menunggu dompet…',
  'desk.notReady': 'Kaunter swap belum dibuka.',
  'desk.processing': 'Swap sedang diproses',
  'desk.badge': 'Sedang diproses',
  'desk.yourReceive': 'Dompet penerima anda',
  'desk.nonCustodial':
    'Anda menghantar dari dompet sendiri dan menandatangani di sana. InterlinkSwap tidak memegang dana dan tidak pernah meminta seed phrase, mnemonic, atau private key.',
  'desk.orders': 'Pesanan kaunter anda',
  footer:
    'Bukan kustodian. Kaunter tetap merekod pesanan ITLG dan USDT pada kadar yang diterbitkan. Swap BSC DEX dilaksanakan di router PancakeSwap V2 {router} dan factory {factory}. InterlinkSwap tidak memegang dana dan tidak pernah meminta seed phrase atau private key.',
  'banner.wrong': 'Dompet ini di chain {chain}. Swap dilaksanakan di BNB Smart Chain (chain ID 56).',
  'modal.title': 'Sambung dompet',
  'modal.lead': 'Bukan kustodian. InterlinkSwap tidak pernah meminta seed phrase, mnemonic, atau private key.',
  'modal.signing': 'Dompet penandatangan',
  'modal.disconnect': 'Putuskan',
  'modal.watching': 'Melihat alamat awam',
  'modal.stop': 'Berhenti melihat',
  'modal.waiting': 'Menunggu dompet…',
  'modal.detected': 'Dikesan dalam pelayar ini',
  'modal.itlxHint': 'InterLink / ITLX tidak dikesan — tampal alamat awam di bawah',
  'modal.notDetected': 'Tidak dikesan dalam pelayar ini',
  'modal.other': 'Tiada dompet yang dipasang — tampal alamat awam di bawah',
  'modal.addressTitle': 'Masukkan Alamat Dompet Awam (ITLX / BEP20)',
  'modal.addressHelp':
    'Mod lihat / penerima. Tampal alamat awam sahaja. Ini membaca baki dan portfolio on-chain, dan boleh dijadikan penerima swap. Ia tidak boleh menandatangani atau memindahkan dana. InterlinkSwap tidak pernah meminta seed phrase, mnemonic, atau private key.',
  'modal.use': 'Guna alamat ini',
  'modal.current': 'Alamat yang dilihat',
  'modal.aria': 'Alamat dompet awam',
  'lang.label': 'Bahasa',
}

const vi: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'Danh mục',
  connect: 'Kết nối',
  watching: 'Đang xem',
  wrongNetwork: 'Sai mạng',
  switch: 'Đổi',
  'mode.fixed': 'Swap cố định ITLG/USDT',
  'desk.title': 'Swap cố định',
  'desk.switchDirection': 'Đổi chiều ITLG và USDT',
  'desk.rate': 'Tỷ giá: 1 ITLG = {rate} USDT (Giá cố định)',
  'desk.pay': 'Bạn trả',
  'desk.receive': 'Bạn nhận',
  'desk.itlgWallet': 'Địa chỉ ví InterLink / ITLG',
  'desk.usdtWallet': 'Địa chỉ ví USDT (BEP20)',
  'desk.connectInterlink': 'Kết nối ví InterLink của bạn',
  'desk.connectWallet': 'Kết nối ví của bạn',
  'desk.swapBusy': 'Đang chờ ví…',
  'desk.notReady': 'Quầy swap chưa mở.',
  'desk.processing': 'Swap đang được xử lý',
  'desk.badge': 'Đang xử lý',
  'desk.yourReceive': 'Ví nhận của bạn',
  'desk.nonCustodial':
    'Bạn gửi từ ví của mình và ký tại đó. InterlinkSwap không giữ tiền và không bao giờ hỏi seed phrase, mnemonic, hoặc private key.',
  'desk.orders': 'Lệnh quầy của bạn',
  footer:
    'Không lưu ký. Quầy cố định ghi nhận lệnh ITLG và USDT theo tỷ giá đã công bố. Swap BSC DEX thực hiện trên router PancakeSwap V2 {router} và factory {factory}. InterlinkSwap không giữ tiền và không bao giờ hỏi seed phrase hoặc private key.',
  'banner.wrong': 'Ví này đang ở chain {chain}. Swap thực hiện trên BNB Smart Chain (chain ID 56).',
  'modal.title': 'Kết nối ví',
  'modal.lead': 'Không lưu ký. InterlinkSwap không bao giờ hỏi seed phrase, mnemonic, hoặc private key.',
  'modal.signing': 'Ví ký giao dịch',
  'modal.disconnect': 'Ngắt kết nối',
  'modal.watching': 'Đang xem địa chỉ công khai',
  'modal.stop': 'Ngừng xem',
  'modal.waiting': 'Đang chờ ví…',
  'modal.detected': 'Đã phát hiện trong trình duyệt này',
  'modal.itlxHint': 'InterLink / ITLX chưa được cài — dán địa chỉ công khai bên dưới',
  'modal.notDetected': 'Không phát hiện trong trình duyệt này',
  'modal.other': 'Không có ví nào được cài — dán địa chỉ công khai bên dưới',
  'modal.addressTitle': 'Nhập địa chỉ ví công khai (ITLX / BEP20)',
  'modal.addressHelp':
    'Chế độ xem / người nhận. Chỉ dán địa chỉ công khai. Chế độ này đọc số dư và danh mục on-chain, và có thể đặt làm người nhận swap. Nó không thể ký hoặc chuyển tiền. InterlinkSwap không bao giờ hỏi seed phrase, mnemonic, hoặc private key.',
  'modal.use': 'Dùng địa chỉ này',
  'modal.current': 'Địa chỉ đang xem',
  'modal.aria': 'Địa chỉ ví công khai',
  'lang.label': 'Ngôn ngữ',
}

const th: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'พอร์ตโฟลิโอ',
  connect: 'เชื่อมต่อ',
  watching: 'กำลังดู',
  wrongNetwork: 'เครือข่ายไม่ถูกต้อง',
  switch: 'สลับ',
  'mode.fixed': 'สวอปคงที่ ITLG/USDT',
  'desk.title': 'สวอปคงที่',
  'desk.switchDirection': 'สลับทิศทาง ITLG และ USDT',
  'desk.rate': 'อัตรา: 1 ITLG = {rate} USDT (ราคาคงที่)',
  'desk.pay': 'คุณจ่าย',
  'desk.receive': 'คุณได้รับ',
  'desk.itlgWallet': 'ที่อยู่กระเป๋า InterLink / ITLG',
  'desk.usdtWallet': 'ที่อยู่กระเป๋า USDT (BEP20)',
  'desk.connectInterlink': 'เชื่อมต่อกระเป๋า InterLink ของคุณ',
  'desk.connectWallet': 'เชื่อมต่อกระเป๋าของคุณ',
  'desk.swapBusy': 'กำลังรอวอลเล็ต…',
  'desk.notReady': 'เคาน์เตอร์สวอปยังไม่เปิด',
  'desk.processing': 'กำลังดำเนินการสวอป',
  'desk.badge': 'กำลังดำเนินการ',
  'desk.yourReceive': 'กระเป๋ารับของคุณ',
  'desk.nonCustodial':
    'คุณส่งจากกระเป๋าของตนเองและลงนามที่นั่น InterlinkSwap ไม่ถือเงินและไม่ขอ seed phrase, mnemonic หรือ private key',
  'desk.orders': 'คำสั่งเคาน์เตอร์ของคุณ',
  footer:
    'ไม่รับฝากสินทรัพย์ เคาน์เตอร์คงที่บันทึกคำสั่ง ITLG และ USDT ตามอัตราที่ประกาศ สวอป BSC DEX ดำเนินการบนเราเตอร์ PancakeSwap V2 {router} และแฟกทอรี {factory} InterlinkSwap ไม่ถือเงินและไม่ขอ seed phrase หรือ private key',
  'banner.wrong': 'กระเป๋านี้อยู่บนเชน {chain} สวอปดำเนินการบน BNB Smart Chain (chain ID 56)',
  'modal.title': 'เชื่อมต่อกระเป๋า',
  'modal.lead': 'ไม่รับฝากสินทรัพย์ InterlinkSwap ไม่ขอ seed phrase, mnemonic หรือ private key',
  'modal.signing': 'กระเป๋าสำหรับลงนาม',
  'modal.disconnect': 'ตัดการเชื่อมต่อ',
  'modal.watching': 'กำลังดูที่อยู่สาธารณะ',
  'modal.stop': 'หยุดดู',
  'modal.waiting': 'กำลังรอวอลเล็ต…',
  'modal.detected': 'พบในเบราว์เซอร์นี้',
  'modal.itlxHint': 'ไม่พบ InterLink / ITLX — วางที่อยู่สาธารณะด้านล่าง',
  'modal.notDetected': 'ไม่พบในเบราว์เซอร์นี้',
  'modal.other': 'ไม่พบวอลเล็ตที่ติดตั้ง — วางที่อยู่สาธารณะด้านล่าง',
  'modal.addressTitle': 'ใส่ที่อยู่กระเป๋าสาธารณะ (ITLX / BEP20)',
  'modal.addressHelp':
    'โหมดดู / ผู้รับ วางเฉพาะที่อยู่สาธารณะ โหมดนี้อ่านยอดและพอร์ตโฟลิโอบนเชน และตั้งเป็นผู้รับสวอปได้ แต่ลงนามหรือย้ายเงินไม่ได้ InterlinkSwap ไม่ขอ seed phrase, mnemonic หรือ private key',
  'modal.use': 'ใช้ที่อยู่นี้',
  'modal.current': 'ที่อยู่ที่กำลังดู',
  'modal.aria': 'ที่อยู่กระเป๋าสาธารณะ',
  'lang.label': 'ภาษา',
}

const zh: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': '资产',
  connect: '连接',
  watching: '查看中',
  wrongNetwork: '网络不正确',
  switch: '切换',
  'mode.fixed': '固定兑换 ITLG/USDT',
  'desk.title': '固定兑换',
  'desk.switchDirection': '切换 ITLG 与 USDT 方向',
  'desk.rate': '汇率：1 ITLG = {rate} USDT（固定价格）',
  'desk.pay': '支付',
  'desk.receive': '收到',
  'desk.itlgWallet': 'InterLink / ITLG 钱包地址',
  'desk.usdtWallet': 'USDT (BEP20) 钱包地址',
  'desk.connectInterlink': '请连接您的 InterLink 钱包',
  'desk.connectWallet': '请连接您的钱包',
  'desk.swapBusy': '正在等待钱包…',
  'desk.notReady': '兑换台尚未开放。',
  'desk.processing': '兑换处理中',
  'desk.badge': '处理中',
  'desk.yourReceive': '您的收款钱包',
  'desk.nonCustodial': '您从自己的钱包发送并在钱包中签名。InterlinkSwap 不持有资金，也从不索取助记词或私钥。',
  'desk.orders': '您的兑换订单',
  footer:
    '非托管。固定兑换台按公布汇率记录 ITLG 与 USDT 订单。BSC DEX 兑换在 PancakeSwap V2 路由 {router} 与工厂 {factory} 上执行。InterlinkSwap 不持有资金，也从不索取助记词或私钥。',
  'banner.wrong': '此钱包在链 {chain}。兑换在 BNB Smart Chain（链 ID 56）上执行。',
  'modal.title': '连接钱包',
  'modal.lead': '非托管。InterlinkSwap 从不索取助记词或私钥。',
  'modal.signing': '签名钱包',
  'modal.disconnect': '断开',
  'modal.watching': '正在查看公开地址',
  'modal.stop': '停止查看',
  'modal.waiting': '正在等待钱包…',
  'modal.detected': '已在此浏览器中检测到',
  'modal.itlxHint': '未检测到 InterLink / ITLX — 请在下方粘贴公开地址',
  'modal.notDetected': '未在此浏览器中检测到',
  'modal.other': '未发现已注入的钱包 — 请在下方粘贴公开地址',
  'modal.addressTitle': '输入公开钱包地址（ITLX / BEP20）',
  'modal.addressHelp':
    '查看 / 收款模式。只粘贴公开地址。该模式读取链上余额与资产，并可设为兑换收款地址。它不能签名或转移资金。InterlinkSwap 从不索取助记词或私钥。',
  'modal.use': '使用此地址',
  'modal.current': '当前查看',
  'modal.aria': '公开钱包地址',
  'lang.label': '语言',
}

const ja: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'ポートフォリオ',
  connect: '接続',
  watching: '表示中',
  wrongNetwork: 'ネットワークが違います',
  switch: '切替',
  'mode.fixed': '固定スワップ ITLG/USDT',
  'desk.title': '固定スワップ',
  'desk.switchDirection': 'ITLG と USDT の方向を切替',
  'desk.rate': 'レート: 1 ITLG = {rate} USDT（固定価格）',
  'desk.pay': '支払い',
  'desk.receive': '受取',
  'desk.itlgWallet': 'InterLink / ITLG ウォレットアドレス',
  'desk.usdtWallet': 'USDT (BEP20) ウォレットアドレス',
  'desk.connectInterlink': 'InterLinkウォレットを接続してください',
  'desk.connectWallet': 'ウォレットを接続してください',
  'desk.swapBusy': 'ウォレットを待っています…',
  'desk.notReady': 'スワップ窓口はまだ開いていません。',
  'desk.processing': 'スワップを処理しています',
  'desk.badge': '処理中',
  'desk.yourReceive': '受取ウォレット',
  'desk.nonCustodial':
    'ご自身のウォレットから送信し、そこで署名します。InterlinkSwap は資金を預からず、シードフレーズや秘密鍵を尋ねません。',
  'desk.orders': '窓口の注文',
  footer:
    '非カストディです。固定窓口は公表レートで ITLG と USDT の注文を記録します。BSC DEX のスワップは PancakeSwap V2 ルーター {router} とファクトリー {factory} で実行されます。InterlinkSwap は資金を預からず、シードフレーズや秘密鍵を尋ねません。',
  'banner.wrong': 'このウォレットはチェーン {chain} です。スワップは BNB Smart Chain（チェーン ID 56）で実行されます。',
  'modal.title': 'ウォレットを接続',
  'modal.lead': '非カストディです。InterlinkSwap はシードフレーズや秘密鍵を尋ねません。',
  'modal.signing': '署名ウォレット',
  'modal.disconnect': '切断',
  'modal.watching': '公開アドレスを表示中',
  'modal.stop': '表示を停止',
  'modal.waiting': 'ウォレットを待っています…',
  'modal.detected': 'このブラウザで検出',
  'modal.itlxHint': 'InterLink / ITLX は注入されていません — 下に公開アドレスを貼り付けてください',
  'modal.notDetected': 'このブラウザでは検出されません',
  'modal.other': '注入されたウォレットがありません — 下に公開アドレスを貼り付けてください',
  'modal.addressTitle': '公開ウォレットアドレスを入力 (ITLX / BEP20)',
  'modal.addressHelp':
    '閲覧 / 受取モードです。公開アドレスのみ貼り付けてください。オンチェーン残高とポートフォリオを読み、スワップの受取先に設定できます。署名や資金移動はできません。InterlinkSwap はシードフレーズや秘密鍵を尋ねません。',
  'modal.use': 'このアドレスを使う',
  'modal.current': '表示中のアドレス',
  'modal.aria': '公開ウォレットアドレス',
  'lang.label': '言語',
}

const ko: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': '포트폴리오',
  connect: '연결',
  watching: '조회 중',
  wrongNetwork: '잘못된 네트워크',
  switch: '전환',
  'mode.fixed': '고정 스왑 ITLG/USDT',
  'desk.title': '고정 스왑',
  'desk.switchDirection': 'ITLG와 USDT 방향 전환',
  'desk.rate': '환율: 1 ITLG = {rate} USDT (고정 가격)',
  'desk.pay': '지불',
  'desk.receive': '수령',
  'desk.itlgWallet': 'InterLink / ITLG 지갑 주소',
  'desk.usdtWallet': 'USDT (BEP20) 지갑 주소',
  'desk.connectInterlink': 'InterLink 지갑을 연결하세요',
  'desk.connectWallet': '지갑을 연결하세요',
  'desk.swapBusy': '지갑을 기다리는 중…',
  'desk.notReady': '스왑 창구가 아직 열리지 않았습니다.',
  'desk.processing': '스왑 처리 중',
  'desk.badge': '처리 중',
  'desk.yourReceive': '받는 지갑',
  'desk.nonCustodial':
    '본인 지갑에서 보내고 그곳에서 서명합니다. InterlinkSwap은 자금을 보관하지 않으며 시드 구문이나 개인 키를 요청하지 않습니다.',
  'desk.orders': '창구 주문',
  footer:
    '비수탁입니다. 고정 창구는 공개된 환율로 ITLG와 USDT 주문을 기록합니다. BSC DEX 스왑은 PancakeSwap V2 라우터 {router}와 팩토리 {factory}에서 실행됩니다. InterlinkSwap은 자금을 보관하지 않으며 시드 구문이나 개인 키를 요청하지 않습니다.',
  'banner.wrong': '이 지갑은 체인 {chain}에 있습니다. 스왑은 BNB Smart Chain(체인 ID 56)에서 실행됩니다.',
  'modal.title': '지갑 연결',
  'modal.lead': '비수탁입니다. InterlinkSwap은 시드 구문이나 개인 키를 요청하지 않습니다.',
  'modal.signing': '서명 지갑',
  'modal.disconnect': '연결 해제',
  'modal.watching': '공개 주소 조회 중',
  'modal.stop': '조회 중지',
  'modal.waiting': '지갑을 기다리는 중…',
  'modal.detected': '이 브라우저에서 감지됨',
  'modal.itlxHint': 'InterLink / ITLX가 주입되지 않았습니다 — 아래에 공개 주소를 붙여넣으세요',
  'modal.notDetected': '이 브라우저에서 감지되지 않음',
  'modal.other': '주입된 지갑이 없습니다 — 아래에 공개 주소를 붙여넣으세요',
  'modal.addressTitle': '공개 지갑 주소 입력 (ITLX / BEP20)',
  'modal.addressHelp':
    '조회 / 수령 모드입니다. 공개 주소만 붙여넣으세요. 온체인 잔액과 포트폴리오를 읽고 스왑 수령자로 설정할 수 있습니다. 서명하거나 자금을 옮길 수 없습니다. InterlinkSwap은 시드 구문이나 개인 키를 요청하지 않습니다.',
  'modal.use': '이 주소 사용',
  'modal.current': '현재 조회',
  'modal.aria': '공개 지갑 주소',
  'lang.label': '언어',
}

const es: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'Cartera',
  connect: 'Conectar',
  watching: 'Viendo',
  wrongNetwork: 'Red incorrecta',
  switch: 'Cambiar',
  'mode.fixed': 'Swap fijo ITLG/USDT',
  'desk.title': 'Swap fijo',
  'desk.switchDirection': 'Cambiar la dirección de ITLG y USDT',
  'desk.rate': 'Tasa: 1 ITLG = {rate} USDT (Precio fijo)',
  'desk.pay': 'Pagas',
  'desk.receive': 'Recibes',
  'desk.itlgWallet': 'Dirección de la billetera InterLink / ITLG',
  'desk.usdtWallet': 'Dirección de la billetera USDT (BEP20)',
  'desk.connectInterlink': 'Conecta tu billetera InterLink',
  'desk.connectWallet': 'Conecta tu billetera',
  'desk.swapBusy': 'Esperando la billetera…',
  'desk.notReady': 'El mostrador aún no está abierto.',
  'desk.processing': 'El swap se está procesando',
  'desk.badge': 'En proceso',
  'desk.yourReceive': 'Tu billetera de cobro',
  'desk.nonCustodial':
    'Envías desde tu propia billetera y firmas allí. InterlinkSwap no custodia fondos y nunca pide una frase semilla, mnemónico o clave privada.',
  'desk.orders': 'Tus órdenes del mostrador',
  footer:
    'Sin custodia. El mostrador fijo registra órdenes de ITLG y USDT a la tasa publicada. Los swaps de BSC DEX se ejecutan en el router de PancakeSwap V2 {router} y la factory {factory}. InterlinkSwap no custodia fondos y nunca pide una frase semilla o clave privada.',
  'banner.wrong': 'Esta billetera está en la cadena {chain}. Los swaps se ejecutan en BNB Smart Chain (chain ID 56).',
  'modal.title': 'Conectar billetera',
  'modal.lead': 'Sin custodia. InterlinkSwap nunca pide una frase semilla, mnemónico o clave privada.',
  'modal.signing': 'Billetera firmante',
  'modal.disconnect': 'Desconectar',
  'modal.watching': 'Viendo una dirección pública',
  'modal.stop': 'Dejar de ver',
  'modal.waiting': 'Esperando la billetera…',
  'modal.detected': 'Detectada en este navegador',
  'modal.itlxHint': 'InterLink / ITLX no está inyectada — pega su dirección pública abajo',
  'modal.notDetected': 'No detectada en este navegador',
  'modal.other': 'No hay una billetera inyectada — pega una dirección pública abajo',
  'modal.addressTitle': 'Introduce la dirección pública (ITLX / BEP20)',
  'modal.addressHelp':
    'Modo de consulta / destinatario. Pega solo una dirección pública. Lee saldos y cartera en cadena, y puede usarse como destinatario del swap. No puede firmar ni mover fondos. InterlinkSwap nunca pide una frase semilla, mnemónico o clave privada.',
  'modal.use': 'Usar esta dirección',
  'modal.current': 'Consulta actual',
  'modal.aria': 'Dirección pública de la billetera',
  'lang.label': 'Idioma',
}

const ar: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'المحفظة',
  connect: 'اتصال',
  watching: 'عرض',
  wrongNetwork: 'شبكة غير صحيحة',
  switch: 'تبديل',
  'mode.fixed': 'مبادلة ثابتة ITLG/USDT',
  'desk.title': 'مبادلة ثابتة',
  'desk.switchDirection': 'تبديل اتجاه ITLG و USDT',
  'desk.rate': 'السعر: 1 ITLG = {rate} USDT (سعر ثابت)',
  'desk.pay': 'تدفع',
  'desk.receive': 'تستلم',
  'desk.itlgWallet': 'عنوان محفظة InterLink / ITLG',
  'desk.usdtWallet': 'عنوان محفظة USDT (BEP20)',
  'desk.connectInterlink': 'صِل محفظة InterLink الخاصة بك',
  'desk.connectWallet': 'صِل محفظتك',
  'desk.swapBusy': 'بانتظار المحفظة…',
  'desk.notReady': 'مكتب المبادلة غير مفتوح بعد.',
  'desk.processing': 'جارٍ معالجة المبادلة',
  'desk.badge': 'قيد المعالجة',
  'desk.yourReceive': 'محفظة الاستلام',
  'desk.nonCustodial':
    'ترسل من محفظتك وتوقّع هناك. لا يحتفظ InterlinkSwap بالأموال ولا يطلب عبارة الاسترداد أو المفتاح الخاص.',
  'desk.orders': 'طلبات المكتب',
  footer:
    'غير احتجازي. يسجّل المكتب الثابت طلبات ITLG و USDT بالسعر المنشور. تُنفَّذ مبادلات BSC DEX على موجّه PancakeSwap V2 {router} والمصنع {factory}. لا يحتفظ InterlinkSwap بالأموال ولا يطلب عبارة الاسترداد أو المفتاح الخاص.',
  'banner.wrong': 'هذه المحفظة على السلسلة {chain}. تُنفَّذ المبادلات على BNB Smart Chain (معرّف السلسلة 56).',
  'modal.title': 'ربط المحفظة',
  'modal.lead': 'غير احتجازي. لا يطلب InterlinkSwap عبارة الاسترداد أو المفتاح الخاص.',
  'modal.signing': 'محفظة التوقيع',
  'modal.disconnect': 'قطع الاتصال',
  'modal.watching': 'عرض عنوان عام',
  'modal.stop': 'إيقاف العرض',
  'modal.waiting': 'بانتظار المحفظة…',
  'modal.detected': 'تم العثور عليها في هذا المتصفح',
  'modal.itlxHint': 'InterLink / ITLX غير مثبتة — الصق العنوان العام أدناه',
  'modal.notDetected': 'غير موجودة في هذا المتصفح',
  'modal.other': 'لا توجد محفظة مثبتة — الصق عنوانًا عامًا أدناه',
  'modal.addressTitle': 'أدخل عنوان المحفظة العام (ITLX / BEP20)',
  'modal.addressHelp':
    'وضع العرض / المستلم. الصق عنوانًا عامًا فقط. يقرأ الأرصدة والمحفظة على السلسلة ويمكن تعيينه مستلمًا للمبادلة. لا يمكنه التوقيع أو نقل الأموال. لا يطلب InterlinkSwap عبارة الاسترداد أو المفتاح الخاص.',
  'modal.use': 'استخدم هذا العنوان',
  'modal.current': 'العرض الحالي',
  'modal.aria': 'عنوان المحفظة العام',
  'lang.label': 'اللغة',
}

const pt: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'Carteira',
  connect: 'Conectar',
  watching: 'A ver',
  wrongNetwork: 'Rede incorreta',
  switch: 'Trocar',
  'mode.fixed': 'Swap fixo ITLG/USDT',
  'desk.title': 'Swap fixo',
  'desk.switchDirection': 'Trocar a direção de ITLG e USDT',
  'desk.rate': 'Taxa: 1 ITLG = {rate} USDT (Preço fixo)',
  'desk.pay': 'Você paga',
  'desk.receive': 'Você recebe',
  'desk.itlgWallet': 'Endereço da carteira InterLink / ITLG',
  'desk.usdtWallet': 'Endereço da carteira USDT (BEP20)',
  'desk.connectInterlink': 'Ligue a sua carteira InterLink',
  'desk.connectWallet': 'Ligue a sua carteira',
  'desk.swapBusy': 'A aguardar a carteira…',
  'desk.notReady': 'O balcão ainda não está aberto.',
  'desk.processing': 'O swap está sendo processado',
  'desk.badge': 'Em processamento',
  'desk.yourReceive': 'A sua carteira de recebimento',
  'desk.nonCustodial':
    'Você envia da sua própria carteira e assina lá. A InterlinkSwap não guarda fundos e nunca pede uma frase-semente, mnemónico ou chave privada.',
  'desk.orders': 'As suas ordens do balcão',
  footer:
    'Sem custódia. O balcão fixo regista ordens de ITLG e USDT à taxa publicada. Os swaps BSC DEX executam no router PancakeSwap V2 {router} e na factory {factory}. A InterlinkSwap não guarda fundos e nunca pede uma frase-semente ou chave privada.',
  'banner.wrong': 'Esta carteira está na chain {chain}. Os swaps executam na BNB Smart Chain (chain ID 56).',
  'modal.title': 'Conectar carteira',
  'modal.lead': 'Sem custódia. A InterlinkSwap nunca pede uma frase-semente, mnemónico ou chave privada.',
  'modal.signing': 'Carteira de assinatura',
  'modal.disconnect': 'Desconectar',
  'modal.watching': 'A ver um endereço público',
  'modal.stop': 'Parar de ver',
  'modal.waiting': 'A aguardar a carteira…',
  'modal.detected': 'Detetada neste navegador',
  'modal.itlxHint': 'InterLink / ITLX não está injetada — cole o endereço público abaixo',
  'modal.notDetected': 'Não detetada neste navegador',
  'modal.other': 'Nenhuma carteira injetada — cole um endereço público abaixo',
  'modal.addressTitle': 'Introduza o endereço público (ITLX / BEP20)',
  'modal.addressHelp':
    'Modo de consulta / destinatário. Cole apenas um endereço público. Lê saldos e a carteira on-chain e pode ser o destinatário do swap. Não pode assinar nem mover fundos. A InterlinkSwap nunca pede uma frase-semente, mnemónico ou chave privada.',
  'modal.use': 'Usar este endereço',
  'modal.current': 'Consulta atual',
  'modal.aria': 'Endereço público da carteira',
  'lang.label': 'Idioma',
}

const hi: Record<MessageKey, string> = {
  ...en,
  'nav.portfolio': 'पोर्टफोलियो',
  connect: 'कनेक्ट',
  watching: 'देख रहे हैं',
  wrongNetwork: 'गलत नेटवर्क',
  switch: 'बदलें',
  'mode.fixed': 'निश्चित स्वैप ITLG/USDT',
  'desk.title': 'निश्चित स्वैप',
  'desk.switchDirection': 'ITLG और USDT की दिशा बदलें',
  'desk.rate': 'दर: 1 ITLG = {rate} USDT (निश्चित कीमत)',
  'desk.pay': 'आप देते हैं',
  'desk.receive': 'आपको मिलता है',
  'desk.itlgWallet': 'InterLink / ITLG वॉलेट पता',
  'desk.usdtWallet': 'USDT (BEP20) वॉलेट पता',
  'desk.connectInterlink': 'अपना InterLink वॉलेट कनेक्ट करें',
  'desk.connectWallet': 'अपना वॉलेट कनेक्ट करें',
  'desk.swapBusy': 'वॉलेट की प्रतीक्षा…',
  'desk.notReady': 'स्वैप डेस्क अभी खुला नहीं है।',
  'desk.processing': 'स्वैप संसाधित हो रहा है',
  'desk.badge': 'प्रक्रिया में',
  'desk.yourReceive': 'आपका प्राप्त करने वाला वॉलेट',
  'desk.nonCustodial':
    'आप अपने वॉलेट से भेजते हैं और वहीं हस्ताक्षर करते हैं। InterlinkSwap धन नहीं रखता और कभी सीड वाक्यांश, निमोनिक या निजी कुंजी नहीं माँगता।',
  'desk.orders': 'आपके डेस्क ऑर्डर',
  footer:
    'गैर-कस्टोडियल। निश्चित डेस्क प्रकाशित दर पर ITLG और USDT ऑर्डर दर्ज करता है। BSC DEX स्वैप PancakeSwap V2 राउटर {router} और फ़ैक्टरी {factory} पर चलते हैं। InterlinkSwap धन नहीं रखता और कभी सीड वाक्यांश या निजी कुंजी नहीं माँगता।',
  'banner.wrong': 'यह वॉलेट चेन {chain} पर है। स्वैप BNB Smart Chain (चेन आईडी 56) पर चलते हैं।',
  'modal.title': 'वॉलेट कनेक्ट करें',
  'modal.lead': 'गैर-कस्टोडियल। InterlinkSwap कभी सीड वाक्यांश, निमोनिक या निजी कुंजी नहीं माँगता।',
  'modal.signing': 'हस्ताक्षर वॉलेट',
  'modal.disconnect': 'डिस्कनेक्ट',
  'modal.watching': 'सार्वजनिक पता देख रहे हैं',
  'modal.stop': 'देखना बंद करें',
  'modal.waiting': 'वॉलेट की प्रतीक्षा…',
  'modal.detected': 'इस ब्राउज़र में मिला',
  'modal.itlxHint': 'InterLink / ITLX इंजेक्ट नहीं है — नीचे सार्वजनिक पता चिपकाएँ',
  'modal.notDetected': 'इस ब्राउज़र में नहीं मिला',
  'modal.other': 'कोई इंजेक्टेड वॉलेट नहीं — नीचे सार्वजनिक पता चिपकाएँ',
  'modal.addressTitle': 'सार्वजनिक वॉलेट पता दर्ज करें (ITLX / BEP20)',
  'modal.addressHelp':
    'देखने / प्राप्तकर्ता मोड। केवल सार्वजनिक पता चिपकाएँ। यह ऑन-चेन बैलेंस और पोर्टफोलियो पढ़ता है और स्वैप प्राप्तकर्ता बन सकता है। यह हस्ताक्षर या धन नहीं ले जा सकता। InterlinkSwap कभी सीड वाक्यांश, निमोनिक या निजी कुंजी नहीं माँगता।',
  'modal.use': 'यह पता उपयोग करें',
  'modal.current': 'वर्तमान देखना',
  'modal.aria': 'सार्वजनिक वॉलेट पता',
  'lang.label': 'भाषा',
}

export const DICT: Record<Lang, Record<MessageKey, string>> = { en, id, ms, vi, th, zh, ja, ko, es, ar, pt, hi }

const STORAGE_KEY = 'intlinkswap.lang'

export function readLangHint(): Lang | null {
  if (typeof document === 'undefined') return null
  const row = document.cookie.split('; ').find((part) => part.startsWith('intlink_lang_hint='))
  return matchLang(row ? decodeURIComponent(row.slice('intlink_lang_hint='.length)) : null)
}

export function detectLanguage(): Lang {
  try {
    const stored = matchLang(localStorage.getItem(STORAGE_KEY))
    if (stored) return stored
  } catch {
    /* private mode */
  }
  const list = typeof navigator !== 'undefined' ? navigator.languages?.length ? navigator.languages : [navigator.language] : []
  for (const item of list) {
    const match = matchLang(item)
    if (match) return match
  }
  return readLangHint() ?? 'en'
}

function fill(template: string, vars?: Record<string, string>): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')
}

type I18nValue = { lang: Lang; setLang: (lang: Lang) => void; t: (key: MessageKey, vars?: Record<string, string>) => string }

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLanguage)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])

  const value = useMemo<I18nValue>(() => {
    return {
      lang,
      setLang(next) {
        try {
          localStorage.setItem(STORAGE_KEY, next)
        } catch {
          /* ignore */
        }
        setLangState(next)
      },
      t(key, vars) {
        return fill(DICT[lang][key] ?? DICT.en[key], vars)
      },
    }
  }, [lang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n must be used within I18nProvider')
  return value
}
