import { getJakartaDateKey, balanceQuizItems } from '../dailyLessonLock.js';
import { generateTextWithGemini, extractJsonFromText } from '../gemini.js';
import { getDasarFallbackLesson } from './grammarDasarFallbacks.js';
import {
  GRAMMAR_THEMES_BY_LEVEL,
  pickNextGrammarTopic,
  recordGrammarTopic,
  toggleGrammarTopic,
  getTopicStatusList,
  mergeGrammarHistory,
  getGrammarHistory
} from '../grammarHistory.js';
import { normalizeLang, normalizeDialect, isCompareEnabled } from '../langConfig.js';
import { generateMultilangGrammarLesson, getMultilangGrammarRoadmap } from './multilang.js';

export const GRAMMAR_LEVEL_META = {
  dasar: {
    id: 'dasar',
    label: 'Dasar (A1–A2)',
    shortLabel: 'Dasar',
    icon: '🌱',
    cefr: 'A1–A2',
    audience: 'an Indonesian adult learner rebuilding strong, clear everyday English foundations',
    styleGuide: 'Use VERY clear, simple, friendly Bahasa Indonesia explanations and short everyday English sentences (daily routines, campus basics, travel, family, simple emails). Avoid heavy linguistics jargon.'
  },
  menengah: {
    id: 'menengah',
    label: 'Menengah (B1–B2)',
    shortLabel: 'Menengah',
    icon: '📘',
    cefr: 'B1–B2',
    audience: 'an Indonesian university lecturer practicing natural workplace, seminar, and everyday English communication',
    styleGuide: 'Use clear Bahasa Indonesia explanations with practical campus, conversation, and writing examples. Include realistic intermediate grammar traps (tense contrast, prepositions, active vs passive, gerund vs infinitive).'
  },
  lanjut: {
    id: 'lanjut',
    label: 'Lanjut (C1)',
    shortLabel: 'Lanjut',
    icon: '🔥',
    cefr: 'C1',
    audience: 'an Indonesian university lecturer mastering polished academic, conference, and journal-grade English',
    styleGuide: 'Provide rigorous Bahasa Indonesia explanations covering nuance, register, and subtle structural exceptions with sharp academic/formal C1 traps (minimal pairs, inversion, subjunctive, clefts).'
  }
};

export function normalizeGrammarLevel(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'menengah';
  if (/(dasar|beginner|basic|pemula|^a1|^a2)/.test(s)) return 'dasar';
  if (/(lanjut|advanced|mahir|tinggi|^c1|^c2)/.test(s)) return 'lanjut';
  return 'menengah';
}

export { GRAMMAR_THEMES_BY_LEVEL };

const GRAMMAR_SCHEMA = {
  type: 'object',
  properties: {
    topic: { type: 'string' },
    explanation: { type: 'string' },
    formula: { type: 'string' },
    examples: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          en: { type: 'string' },
          id: { type: 'string' }
        },
        required: ['en', 'id']
      }
    },
    usageNotes: { type: 'string' },
    quizzes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string' },
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          answer: { type: 'string' },
          explanation: { type: 'string' }
        },
        required: ['type', 'question', 'options', 'answer', 'explanation']
      }
    }
  },
  required: ['topic', 'explanation', 'formula', 'examples', 'usageNotes', 'quizzes']
};

function getFallbackForLevel(level, todayKey, topicHint = '', excludeTopics = []) {
  if (level === 'dasar') {
    return getDasarFallbackLesson(todayKey, topicHint, excludeTopics);
  }

  if (level === 'menengah') {
    return {
      level: 'menengah',
      levelLabel: GRAMMAR_LEVEL_META.menengah.label,
      topic: 'Present Perfect vs Simple Past',
      explanation: 'Simple Past (V2) dipakai untuk kejadian yang waktunya sudah selesai dan jelas di masa lampau (yesterday, last week, in 2020). Present Perfect (have/has + V3) dipakai saat waktu pastinya tidak disebut atau hasilnya masih berdampak sampai sekarang (already, yet, just, since, for).',
      formula: 'Simple Past: S + V2  |  Present Perfect: S + have/has + V3',
      examples: [
        { en: 'I submitted the journal article yesterday.', id: 'Saya mengirim artikel jurnal itu kemarin. (waktu selesai jelas)' },
        { en: 'I have already submitted the journal article.', id: 'Saya sudah mengirim artikel jurnal itu. (hasilnya relevan sekarang)' },
        { en: 'She has taught at this university since 2018.', id: 'Dia sudah mengajar di universitas ini sejak 2018. (masih berlangsung)' }
      ],
      usageNotes: 'Hindari memasangkan Present Perfect dengan keterangan waktu lampau yang sudah selesai seperti "yesterday" atau "last year" (salah: "I have visited Bali last year", benar: "I visited Bali last year").',
      quizzes: balanceQuizItems([
        { type: 'fill_blank', question: 'I _____ my research proposal last Friday.', options: ['submitted', 'have submitted', 'had submit', 'am submitted'], answer: 'submitted', explanation: 'Arti: "Saya mengirim proposal penelitian saya Jumat lalu."\n• Kenapa benar: "Last Friday" adalah waktu lampau yang sudah selesai, sehingga wajib memakai Simple Past "submitted".\n• Kenapa salah: "have submitted" tidak dipasangkan dengan waktu lampau spesifik; "had submit" salah bentuk (seharusnya had submitted); "am submitted" bentuk pasif yang salah arti.' },
        { type: 'synonym_antonym', question: 'Choose the closest SYNONYM of "submitted" in: "She submitted her paper yesterday."', options: ['Turned in', 'Delayed', 'Cancelled', 'Withdrew'], answer: 'Turned in', explanation: 'Arti: "Dia menyerahkan makalahnya kemarin."\n• Kenapa benar: "submitted" (menyerahkan/mengirimkan tugas) bersinonim erat dengan "Turned in".\n• Kenapa salah: "Delayed" = menunda; "Cancelled" = membatalkan; "Withdrew" = menarik kembali (antonim!).' },
        { type: 'en_to_id', question: 'Translate into accurate Bahasa Indonesia: "She has taught at this university since 2018."', options: ['Dia sudah mengajar di universitas ini sejak 2018.', 'Dia pernah mengajar di universitas ini tahun 2018 saja.', 'Dia akan mulai mengajar di universitas ini pada 2018.', 'Dia berhenti mengajar di universitas ini sejak 2018.'], answer: 'Dia sudah mengajar di universitas ini sejak 2018.', explanation: 'Arti: Present Perfect "has taught ... since 2018".\n• Kenapa benar: Menyatakan tindakan yang dimulai tahun 2018 dan masih berlangsung hingga sekarang.\n• Kenapa salah: Opsi lain mengartikannya sebagai sudah berhenti, hanya tahun 2018, atau masa depan.' },
        { type: 'definition_en', question: 'Which English definition best explains the word "curriculum"?', options: ['The subjects and courses taught in a school or university', 'A short message sent after a meeting', 'The room where professors eat lunch', 'A financial fine for returning books late'], answer: 'The subjects and courses taught in a school or university', explanation: 'Arti: "curriculum" = kurikulum.\n• Kenapa benar: Daftar mata kuliah dan materi ajar di institusi pendidikan disebut "curriculum".\n• Kenapa salah: Opsi lain mendeskripsikan memo, kantin, dan denda perpustakaan.' },
        { type: 'fill_blank', question: 'Have you _____ the final exam papers yet?', options: ['graded', 'grade', 'grading', 'grades'], answer: 'graded', explanation: 'Arti: "Apakah kamu sudah menilai lembar ujian akhir?"\n• Kenapa benar: Pola tanya Present Perfect: Have + subject + V3 ("graded").\n• Kenapa salah: "grade/grades" adalah V1; "grading" adalah V-ing (butuh to be).' },
        { type: 'id_to_en', question: 'Translate into the best English sentence: "Mereka meluncurkan kurikulum baru dua bulan lalu."', options: ['They launched the new curriculum two months ago.', 'They have launched the new curriculum two months ago.', 'They launch the new curriculum two months ago.', 'They have been launched the new curriculum two months ago.'], answer: 'They launched the new curriculum two months ago.', explanation: 'Arti: Penanda waktu lampau selesai "two months ago".\n• Kenapa benar: Wajib memakai Simple Past V2 ("launched").\n• Kenapa salah: Present Perfect tidak boleh memakai "two months ago"; "launch" masa kini; "have been launched" salah makna pasif.' },
        { type: 'error_check', question: 'Choose the ONLY grammatically correct sentence:', options: ['I saw her yesterday afternoon.', 'I have seen her yesterday afternoon.', 'I have saw her yesterday afternoon.', 'I seen her yesterday afternoon.'], answer: 'I saw her yesterday afternoon.', explanation: 'Arti: "Saya melihatnya kemarin sore."\n• Kenapa benar: "Yesterday afternoon" wajib berpasangan dengan Simple Past "saw".\n• Kenapa salah: "have seen ... yesterday" mencampur Present Perfect dengan waktu selesai; "have saw" salah V3; "I seen" kurang auxiliary.' },
        { type: 'synonym_antonym', question: 'Choose the ANTONYM (opposite) of "received" in: "We haven\'t received a reply since Monday."', options: ['Sent', 'Accepted', 'Collected', 'Obtained'], answer: 'Sent', explanation: 'Arti: "Kami belum menerima balasan sejak hari Senin."\n• Kenapa benar: Lawan kata "received" (menerima) adalah "Sent" (mengirim).\n• Kenapa salah: "Accepted", "Collected", dan "Obtained" semuanya dekat maknanya dengan menerima/memperoleh.' },
        { type: 'fill_blank', question: 'He _____ his laptop password, so he cannot open the slides right now.', options: ['has forgotten', 'forgot', 'forgets', 'was forgetting'], answer: 'has forgotten', explanation: 'Arti: "Dia lupa kata sandi laptopnya, sehingga tidak bisa membuka slide sekarang."\n• Kenapa benar: Kejadian lampau yang dampaknya langsung terasa sekarang ("cannot open right now") memakai Present Perfect "has forgotten".\n• Kenapa salah: "forgot" tidak menonjolkan dampak saat ini; "forgets" kebiasaan; "was forgetting" tidak alami.' },
        { type: 'definition_en', question: 'Choose the word matching this English definition: "To carefully examine data or text in order to understand it better."', options: ['Analyze', 'Cancel', 'Delay', 'Ignore'], answer: 'Analyze', explanation: 'Arti: "Analyze" = menganalisis.\n• Kenapa benar: Memeriksa data atau teks secara cermat untuk memahaminya disebut "analyze".\n• Kenapa salah: "Cancel" = membatalkan; "Delay" = menunda; "Ignore" = mengabaikan.' },
        { type: 'en_to_id', question: 'Translate into accurate Bahasa Indonesia: "We have discussed this policy for two hours."', options: ['Kami sudah mendiskusikan kebijakan ini selama dua jam.', 'Kami akan mendiskusikan kebijakan ini dua jam lagi.', 'Kami mendiskusikan kebijakan ini dua jam yang lalu.', 'Kami menolak kebijakan ini selama dua jam.'], answer: 'Kami sudah mendiskusikan kebijakan ini selama dua jam.', explanation: 'Arti: "have discussed ... for two hours" = durasi sampai sekarang.\n• Kenapa benar: "for two hours" dengan Present Perfect berarti diskusi berlangsung selama 2 jam hingga kini.\n• Kenapa salah: Opsi lain menggeser waktu ke masa depan atau lampau selesai, atau mengganti "discussed" jadi menolak.' },
        { type: 'fill_blank', question: 'I have lived in Yogyakarta _____ 2019, and I love the city.', options: ['since', 'for', 'ago', 'from'], answer: 'since', explanation: 'Arti: "Saya tinggal di Yogyakarta sejak tahun 2019, dan saya menyukai kota ini."\n• Kenapa benar: "Since" diikuti titik awal waktu spesifik (2019).\n• Kenapa salah: "for" diikuti durasi (misal "for six years"); "ago" hanya untuk Simple Past; "from" biasanya butuh pasangan "to".' },
        { type: 'id_to_en', question: 'Translate into the best English sentence: "Apakah kamu pernah menghadiri lokakarya di luar negeri?"', options: ['Have you ever attended a workshop abroad?', 'Did you ever attended a workshop abroad?', 'Have you ever attend a workshop abroad?', 'Have you attended a workshop abroad last year?'], answer: 'Have you ever attended a workshop abroad?', explanation: 'Arti: Pertanyaan pengalaman hidup tanpa waktu spesifik.\n• Kenapa benar: Pola: Have + S + ever + V3 ("attended").\n• Kenapa salah: "Did ... attended" dobel lampau; "Have ... attend" kurang V3; "last year" tidak cocok dengan "Have".' },
        { type: 'error_check', question: 'Choose the sentence with NO grammar mistake:', options: ['She has written two books already.', 'She has wrote two books already.', 'She have written two books already.', 'She writes two books already.'], answer: 'She has written two books already.', explanation: 'Arti: "Dia sudah menulis dua buku."\n• Kenapa benar: Urutan write – wrote – written. Subjek tunggal "She" + "has" + V3 "written".\n• Kenapa salah: "has wrote" memakai V2 bukan V3; "She have" salah auxiliary; "writes ... already" salah tense.' },
        { type: 'synonym_antonym', question: 'Choose the closest SYNONYM of "recent" in: "I read a recent study on education."', options: ['Latest', 'Ancient', 'Outdated', 'Imaginary'], answer: 'Latest', explanation: 'Arti: "Saya membaca penelitian terbaru tentang pendidikan."\n• Kenapa benar: "recent" (terkini/baru-baru ini) bersinonim erat dengan "Latest".\n• Kenapa salah: "Ancient" dan "Outdated" justru berarti kuno/usang (antonim!); "Imaginary" = khayalan.' },
        { type: 'definition_en', question: 'Which English definition best explains "abroad"?', options: ['In or to a foreign country', 'Inside the campus library', 'Close to your own house', 'On the second floor of a building'], answer: 'In or to a foreign country', explanation: 'Arti: "abroad" = di / ke luar negeri.\n• Kenapa benar: Frasa "workshop abroad" berarti lokakarya di luar negeri.\n• Kenapa salah: Opsi lain menggambarkan lokasi dalam negeri/gedung.' },
        { type: 'en_to_id', question: 'Translate into accurate Bahasa Indonesia: "When did you complete your doctoral degree?"', options: ['Kapan Anda menyelesaikan gelar doktor Anda?', 'Sudah berapa lama Anda menempuh gelar doktor?', 'Apakah Anda sedang menyelesaikan gelar doktor?', 'Mengapa Anda menunda gelar doktor Anda?'], answer: 'Kapan Anda menyelesaikan gelar doktor Anda?', explanation: 'Arti: Pertanyaan "When did you complete...?" menanyakan titik waktu selesai di masa lampau.\n• Kenapa benar: Tepat menerjemahkan "When" (kapan) dan "complete" (menyelesaikan).\n• Kenapa salah: "Sudah berapa lama" = "How long have you...?".' },
        { type: 'fill_blank', question: 'She has not sent a single _____ since the conference ended last week.', options: ['reply', 'replied', 'replying', 'replies'], answer: 'reply', explanation: 'Arti: "Dia belum mengirim satu balasan pun sejak konferensi berakhir minggu lalu."\n• Kenapa benar: Setelah frasa "a single" (satu buah), kita membutuhkan kata benda tunggal: "reply".\n• Kenapa salah: "replied" (V2/V3), "replying" (V-ing), dan "replies" (jamak) tidak cocok setelah "a single".' },
        { type: 'id_to_en', question: 'Translate into the best English sentence: "Dia belum pernah membaca novel berbahasa Inggris sebelumnya."', options: ['She has never read an English novel before.', 'She did never read an English novel before.', 'She has never reading an English novel before.', 'She have never read an English novel before.'], answer: 'She has never read an English novel before.', explanation: 'Arti: Pengalaman hidup negatif dengan "never ... before".\n• Kenapa benar: She + has + never + V3 ("read") + an English novel before.\n• Kenapa salah: "did never" tidak alami; "never reading" salah bentuk; "She have" salah auxiliary.' },
        { type: 'error_check', question: 'Spot the ONLY grammatically correct sentence:', options: ['How long have you known Professor Hadi?', 'How long did you known Professor Hadi?', 'How long are you knowing Professor Hadi?', 'How long have you knew Professor Hadi?'], answer: 'How long have you known Professor Hadi?', explanation: 'Arti: "Sudah berapa lama Anda mengenal Profesor Hadi?"\n• Kenapa benar: "know" adalah stative verb (tidak pakai -ing); urutan know – knew – known, jadi pakai "have you known".\n• Kenapa salah: "did ... known" mencampur auxiliary; "are knowing" salah stative verb; "have ... knew" memakai V2.' }
      ], `${todayKey}:grammar:menengah`),
      source: 'fallback'
    };
  }

  return {
    level: 'lanjut',
    levelLabel: GRAMMAR_LEVEL_META.lanjut.label,
    topic: 'Inversion after Negative Adverbials',
    explanation: 'PENGGUNAAN INVERSION: Pembalikan posisi subjek dan auxiliary verb (kata kerja bantu) yang dilakukan ketika kalimat diawali oleh kata keterangan bernada negatif atau terbatas untuk penekanan gaya formal/akademik.',
    formula: 'Negative Adverb + Auxiliary Verb (do/does/did/have/had/should/is) + Subject + Main Verb',
    examples: [
      { en: 'Not only did he finish the report, but he also presented it.', id: 'Dia tidak hanya menyelesaikan laporan, tetapi juga mempresentasikannya.' },
      { en: 'Rarely have I seen such a dedicated student.', id: 'Jarang sekali saya melihat mahasiswa yang sededikasi itu.' },
      { en: 'Under no circumstances should you leave the door unlocked.', id: 'Dalam kondisi bagaimanapun Anda tidak boleh membiarkan pintu tidak terkunci.' }
    ],
    usageNotes: 'Ingat! Setelah adverb negatif, pola kalimat berubah seperti bentuk kalimat tanya (auxiliary ditaruh sebelum subjek), dan kata kerja utamanya tetap dasar (bukan V2 setelah "did").',
    quizzes: balanceQuizItems([
      { type: 'fill_blank', question: 'Hardly _____ the house when it started to rain heavily.', options: ['had I left', 'I had left', 'did I left', 'I left'], answer: 'had I left', explanation: 'Arti: "Baru saja saya meninggalkan rumah ketika hujan mulai turun deras."\n• Kenapa benar: Inversi past perfect "Hardly ... when" wajib memakai "had + S + V3" -> "had I left".\n• Kenapa salah: "I had left" tidak diinversi; "did I left" salah karena setelah "did" harus V1; "I left" salah pola dan tense.' },
      { type: 'synonym_antonym', question: 'Choose the closest SYNONYM of "seldom" in: "Seldom do we hear such a compelling argument."', options: ['Rarely', 'Frequently', 'Always', 'Continuously'], answer: 'Rarely', explanation: 'Arti: "Jarang sekali kita mendengar argumen sekuat itu."\n• Kenapa benar: "seldom" bermakna jarang sekali, bersinonim langsung dengan "Rarely".\n• Kenapa salah: "Frequently", "Always", dan "Continuously" semuanya bermakna sering/selalu (antonim!).' },
      { type: 'en_to_id', question: 'Translate into accurate Bahasa Indonesia: "Under no circumstances should students share their exam passwords."', options: ['Mahasiswa dilarang keras membagi kata sandi ujian.', 'Mahasiswa boleh membagi kata sandi jika mendesak.', 'Mahasiswa sebaiknya membagi kata sandi sebelum tes.', 'Hanya tingkat akhir yang boleh pegang kata sandi.'], answer: 'Mahasiswa dilarang keras membagi kata sandi ujian.', explanation: 'Arti: "Under no circumstances" = dalam kondisi/keadaan apa pun tidak boleh.\n• Kenapa benar: Mengungkapkan larangan mutlak yang tegas dalam gaya formal.\n• Kenapa salah: Opsi lain justru membolehkan atau menyempitkan makna larangan.' },
      { type: 'definition_en', question: 'Which English definition best explains the word "contradiction"?', options: ['Conflict between two statements that cannot be true', 'A polite request made to a colleague before class', 'A summary at the end of a research chapter', 'A steady increase in student attendance'], answer: 'Conflict between two statements that cannot be true', explanation: 'Arti: "contradiction" = pertentangan / kontradiksi.\n• Kenapa benar: Dua pernyataan atau fakta yang saling bertentangan dan tidak mungkin keduanya benar sekaligus disebut "contradiction".\n• Kenapa salah: Opsi lain menjelaskan permintaan sopan, ringkasan, dan kenaikan kehadiran.' },
      { type: 'fill_blank', question: 'Not only _____ late, but he also forgot the presentation slides.', options: ['did he arrive', 'he arrived', 'did he arrived', 'he did arrive'], answer: 'did he arrive', explanation: 'Arti: "Ia tidak hanya datang terlambat, tetapi juga melupakan slide presentasinya."\n• Kenapa benar: Setelah "Not only" di awal kalimat, gunakan inversi: did + subjek + V1 ("arrive").\n• Kenapa salah: "he arrived" tidak diinversi; "did he arrived" dobel lampau; "he did arrive" bukan urutan inversi.' },
      { type: 'id_to_en', question: 'Translate into the best formal English sentence: "Belum pernah sebelumnya saya menemui metode yang membingungkan itu."', options: ['Never before have I seen such a confusing method.', 'Never before I have seen such a confusing method.', 'Never before did I seen such a confusing method.', 'Never before have seen I such a confusing method.'], answer: 'Never before have I seen such a confusing method.', explanation: 'Arti: Inversi Present Perfect dengan "Never before".\n• Kenapa benar: Pola formal: Never before + have + S (I) + V3 (seen).\n• Kenapa salah: Opsi kedua tidak diinversi; ketiga mencampur "did + V3"; keempat salah posisi subjek.' },
      { type: 'error_check', question: 'Choose the ONLY grammatically correct sentence:', options: ['Never has she missed an international seminar.', 'Never she has missed an international seminar.', 'Never has missed she an international seminar.', 'Never did she missed an international seminar.'], answer: 'Never has she missed an international seminar.', explanation: 'Arti: "Tidak pernah ia melewatkan seminar internasional."\n• Kenapa benar: Struktur inversi benar: Negative Adverb + Auxiliary (has) + Subject (she) + V3 (missed).\n• Kenapa salah: Opsi lain tidak menginversi, menaruh verb sebelum subjek, atau mencampur "did + V2".' },
      { type: 'synonym_antonym', question: 'Choose the ANTONYM (opposite) of "confidential" in: "Do not record the confidential meeting."', options: ['Public', 'Private', 'Restricted', 'Classified'], answer: 'Public', explanation: 'Arti: "Jangan merekam rapat rahasia tersebut."\n• Kenapa benar: "confidential" (rahasia/terbatas) berlawanan arti dengan "Public" (terbuka untuk umum).\n• Kenapa salah: "Private", "Restricted", dan "Classified" semuanya sinonim dari rahasia/terbatas.' },
      { type: 'fill_blank', question: 'No sooner _____ the lecture than the microphone stopped working.', options: ['had she begun', 'she had begun', 'did she begun', 'had she began'], answer: 'had she begun', explanation: 'Arti: "Baru saja ia memulai kuliah, mikrofon langsung berhenti berfungsi."\n• Kenapa benar: Pola baku "No sooner ... than" menggunakan past perfect inversion "had + S + V3 (begun)".\n• Kenapa salah: "she had begun" tidak diinversi; "did she begun" salah pasangan auxiliary; "began" adalah V2 (bukan V3).' },
      { type: 'definition_en', question: 'Choose the word matching this English definition: "To fail to give attention or fail to notice something important."', options: ['Overlook', 'Verify', 'Substantiate', 'Articulate'], answer: 'Overlook', explanation: 'Arti: "Overlook" = melewatkan / kurang memperhatikan.\n• Kenapa benar: Melewatkan detail penting tanpa sengaja disebut "overlook".\n• Kenapa salah: "Verify" = memverifikasi; "Substantiate" = membuktikan dengan data; "Articulate" = menyampaikan dengan jelas.' },
      { type: 'en_to_id', question: 'Translate into accurate Bahasa Indonesia: "Little did he realize that his short paper would reshape the field."', options: ['Ia tak menyangka makalahnya akan mengubah bidang itu.', 'Ia sedikit sadar makalahnya akan ditolak.', 'Ia baru sadar setelah menulis buku panjang.', 'Ia bangga meramalkan perubahan besar makalahnya.'], answer: 'Ia tak menyangka makalahnya akan mengubah bidang itu.', explanation: 'Arti: "Little did he realize" = idiom negatif inversi yang berarti sama sekali tidak menyadari/menyangka.\n• Kenapa benar: "Little" di sini bermakna negatif (bukan "sedikit"), dan "reshape" berarti mengubah bentuk/arah bidang keilmuan.\n• Kenapa salah: Mengartikan "little" sebagai "sedikit" adalah jebakan penerjemahan paling umum!' },
      { type: 'fill_blank', question: 'Only by practicing _____ can you build genuine speaking fluency.', options: ['consistently', 'consistent', 'consistency', 'consist'], answer: 'consistently', explanation: 'Arti: "Hanya dengan berlatih secara konsisten kamu bisa membangun kefasihan bicara sejati."\n• Kenapa benar: Kata acak dalam kalimat ini menguji kelas kata (word form): yang menerangkan kata kerja "practicing" adalah adverb "consistently".\n• Kenapa salah: "consistent" = kata sifat; "consistency" = kata benda; "consist" = kata kerja (berbeda arti).' },
      { type: 'id_to_en', question: 'Translate into the best formal English sentence: "Jarang sekali mahasiswa mempertanyakan asumsi di buku teks."', options: ['Rarely do students question textbook assumptions.', 'Rarely students question textbook assumptions.', 'Rarely are students question textbook assumptions.', 'Rarely does students question textbook assumptions.'], answer: 'Rarely do students question textbook assumptions.', explanation: 'Arti: Inversi Present Simple dengan subjek jamak "students".\n• Kenapa benar: Rarely + do + students (jamak) + V1 ("question").\n• Kenapa salah: Opsi kedua tidak diinversi; ketiga memakai "are" dengan V1; keempat memakai "does" untuk jamak.' },
      { type: 'error_check', question: 'Choose the sentence that contains NO grammar error:', options: ['Seldom does he speak without solid evidence.', 'Seldom he speaks without solid evidence.', 'Seldom does he speaks without solid evidence.', 'Seldom did he spoke without solid evidence.'], answer: 'Seldom does he speak without solid evidence.', explanation: 'Arti: "Jarang sekali ia berbicara tanpa bukti yang kuat."\n• Kenapa benar: Setelah "does", kata kerja kembali ke V1 dasar "speak" (tanpa -s).\n• Kenapa salah: Opsi lain tidak diinversi, dobel -s ("does he speaks"), atau mencampur "did + V2".' },
      { type: 'synonym_antonym', question: 'Choose the closest SYNONYM of "outage" in: "In no way is our department responsible for the software outage."', options: ['Disruption', 'Upgrade', 'Launch', 'Subscription'], answer: 'Disruption', explanation: 'Arti: "Jurusan kami sama sekali tidak bertanggung jawab atas gangguan/padamnya perangkat lunak tersebut."\n• Kenapa benar: "outage" (pemadaman/gangguan layanan) bersinonim erat dengan "Disruption".\n• Kenapa salah: "Upgrade", "Launch", dan "Subscription" tidak berarti gangguan layanan.' },
      { type: 'definition_en', question: 'Which English definition best describes "on no account"?', options: ['Not for any reason; never under any condition', 'Based on a recent financial report', 'Only after getting written approval', 'Once every academic semester'], answer: 'Not for any reason; never under any condition', explanation: 'Arti: "on no account" = dengan alasan apa pun tidak boleh.\n• Kenapa benar: Frasa negatif kuat ini berarti larangan mutlak tanpa pengecualian.\n• Kenapa salah: "Account" di sini bukan berarti rekening/laporan keuangan!' },
      { type: 'en_to_id', question: 'Translate into accurate Bahasa Indonesia: "On no account must this draft be distributed before peer review."', options: ['Draf ini dilarang disebar sebelum tinjauan sejawat.', 'Draf ini wajib disebar sebelum tinjauan sejawat.', 'Draf ini dicetak bila tanpa tinjauan sejawat.', 'Draf ini disimpan sesudah disebarkan.'], answer: 'Draf ini dilarang disebar sebelum tinjauan sejawat.', explanation: 'Arti: "On no account" sudah mengandung makna negatif mutlak.\n• Kenapa benar: Bentuk pasif "be distributed" + "before peer review" = dilarang disebarkan sebelum tinjauan sejawat.\n• Kenapa salah: Opsi lain justru membalik perintah atau salah membaca "before".' },
      { type: 'fill_blank', question: 'Neither the dean nor the lecturers _____ informed of the sudden schedule shift.', options: ['were', 'was', 'have', 'had been'], answer: 'were', explanation: 'Arti: "Baik dekan maupun para dosen tidak diberitahu mengenai perubahan jadwal mendadak itu."\n• Kenapa benar: Pada "neither ... nor", kata kerja mengikuti subjek terdekat ("the lecturers" = jamak) dan kalimat ini pasif lampau -> "were".\n• Kenapa salah: "was" untuk tunggal; "have" tidak membentuk pasif tanpa "been"; "had been" mengubah makna ke past perfect tanpa penanda waktu lampau kedua.' },
      { type: 'id_to_en', question: 'Translate into the best formal English sentence: "Begitu rumitnya teori itu hingga para pakar pun memperdebatkannya."', options: ['So complex was the theory that experts debated it.', 'So complex the theory was that experts debated it.', 'So complex did the theory that experts debated it.', 'So complex were the theory that experts debated it.'], answer: 'So complex was the theory that experts debated it.', explanation: 'Arti: Inversi "So + adjective" untuk penekanan.\n• Kenapa benar: "So complex" + to be tunggal "was" + subjek "the theory" + that...\n• Kenapa salah: Opsi kedua tidak diinversi; ketiga memakai "did" tanpa verb dasar; keempat memakai "were" untuk subjek tunggal.' },
      { type: 'error_check', question: 'Spot the ONLY grammatically correct sentence:', options: ['Not once did he offer an apology for arriving late.', 'Not once he offered an apology for arriving late.', 'Not once did he offered an apology for arriving late.', 'Not once offered he an apology for arriving late.'], answer: 'Not once did he offer an apology for arriving late.', explanation: 'Arti: "Tidak sekali pun ia menyampaikan permintaan maaf karena datang terlambat."\n• Kenapa benar: "Not once" di awal kalimat memicu inversi past simple: did + he + V1 ("offer").\n• Kenapa salah: Opsi lain tidak diinversi, dobel lampau ("did he offered"), atau membalik main verb tanpa auxiliary.' }
    ], `${todayKey}:grammar:lanjut`),
    source: 'fallback'
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });

  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
  const todayKey = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : getJakartaDateKey();

  // Merge client-supplied history if provided
  if (body.history && typeof body.history === 'object') {
    mergeGrammarHistory(body.history);
  }

  // Handle special grammar roadmap actions
  if (body.action === 'markCompleted') {
    const targetLevel = normalizeGrammarLevel(body.level);
    const topic = String(body.topic || '').trim();
    const score = Number.isFinite(Number(body.score)) ? Number(body.score) : null;
    if (topic) {
      recordGrammarTopic(targetLevel, topic, todayKey, score);
    }
    const roadmap = pickNextGrammarTopic(targetLevel, {
      excludeTopics: Array.isArray(body.excludeTopics) ? body.excludeTopics : []
    });
    return res.status(200).json({
      ok: true,
      history: getGrammarHistory(),
      roadmap
    });
  }

  if (body.action === 'toggleTopic') {
    const targetLevel = normalizeGrammarLevel(body.level);
    const topicOrIndex = body.index !== undefined ? body.index : body.topic;
    const forceState = typeof body.completed === 'boolean' ? body.completed : null;
    const result = toggleGrammarTopic(targetLevel, topicOrIndex, forceState);
    const roadmap = pickNextGrammarTopic(targetLevel);
    return res.status(200).json({
      ok: true,
      result,
      history: getGrammarHistory(),
      roadmap,
      topicList: getTopicStatusList(targetLevel)
    });
  }

  const reqLang = normalizeLang(body.lang || req.query?.lang);
  const reqDialect = normalizeDialect(body.dialect || req.query?.dialect);
  const reqCompare = isCompareEnabled(body.compare ?? req.query?.compare);

  if (body.action === 'getRoadmap' && reqLang !== 'en') {
    const topicLists = {
      dasar: getMultilangGrammarRoadmap(reqLang, 'dasar').map((t, idx) => ({ index: idx, code: t.code, topic: t.title, completed: false })),
      menengah: getMultilangGrammarRoadmap(reqLang, 'menengah').map((t, idx) => ({ index: idx, code: t.code, topic: t.title, completed: false })),
      lanjut: getMultilangGrammarRoadmap(reqLang, 'lanjut').map((t, idx) => ({ index: idx, code: t.code, topic: t.title, completed: false }))
    };
    return res.status(200).json({ ok: true, lang: reqLang, topicLists });
  }

  if (body.action === 'getRoadmap') {
    const roadmaps = {
      dasar: pickNextGrammarTopic('dasar'),
      menengah: pickNextGrammarTopic('menengah'),
      lanjut: pickNextGrammarTopic('lanjut')
    };
    const topicLists = {
      dasar: getTopicStatusList('dasar'),
      menengah: getTopicStatusList('menengah'),
      lanjut: getTopicStatusList('lanjut')
    };
    return res.status(200).json({
      ok: true,
      history: getGrammarHistory(),
      roadmaps,
      topicLists
    });
  }

  const level = normalizeGrammarLevel(body.level || req.query?.level);
  const meta = GRAMMAR_LEVEL_META[level];
  const excludeTopics = Array.isArray(body.excludeTopics) ? body.excludeTopics.filter(Boolean) : [];
  const requestedTopic = String(body.topic || '').trim();

  if (reqLang !== 'en' || reqCompare) {
    const roadmapList = reqLang !== 'en' ? getMultilangGrammarRoadmap(reqLang, level) : [];
    const chosenTopicObj = requestedTopic
      ? roadmapList.find((t) => t.title === requestedTopic || t.code === requestedTopic) || { code: 'CUSTOM', title: requestedTopic }
      : roadmapList.find((t) => !excludeTopics.includes(t.title) && !excludeTopics.includes(t.code)) || roadmapList[0] || null;
    const enLearned = getGrammarHistory();
    const excludeEnTopics = Array.isArray(body.excludeEnTopics) && body.excludeEnTopics.length > 0
      ? body.excludeEnTopics
      : Object.values(enLearned || {}).flatMap((v) => Array.isArray(v?.completed) ? v.completed : []);
    const payload = await generateMultilangGrammarLesson({
      lang: reqLang,
      dialect: reqDialect,
      compare: true,
      level,
      topic: chosenTopicObj,
      excludeEnTopics
    });
    return res.status(200).json({
      ...payload,
      levelLabel: meta.label,
      topicList: roadmapList.map((t, idx) => ({ index: idx, code: t.code, topic: t.title }))
    });
  }

  const roadmap = pickNextGrammarTopic(level, { excludeTopics, requestedTopic });
  const activeTheme = roadmap.topic;

  const avoidBlock = roadmap.learnedTopics.length > 0
    ? `\nSTRICTLY FORBIDDEN — DO NOT REPEAT (the learner has ALREADY studied these topics):\n${roadmap.learnedTopics.map((t) => `- ${t}`).join('\n')}\nYou MUST teach "${activeTheme}" and NEVER repeat or recycle any of the forbidden topics above.\n`
    : '';

  const roadmapMeta = {
    topicIndex: roadmap.topicIndex,
    totalTopics: roadmap.totalTopics,
    completedCount: roadmap.completedCount,
    learnedTopics: roadmap.learnedTopics,
    nextRecommendedTopic: roadmap.nextRecommendedTopic,
    nextRecommendedLevel: roadmap.nextRecommendedLevel,
    nextRecommendedLevelLabel: roadmap.nextRecommendedLevelLabel,
    levelCompleted: roadmap.levelCompleted
  };

  const prompt = `You are a Master English Grammar Educator coaching ${meta.audience}.
Selected Difficulty Level: ${meta.label} (${meta.cefr}).
Target Focus Topic: "${activeTheme}".
${avoidBlock}
Teaching Style Requirement:
${meta.styleGuide}

Generate ONE clear, focused grammar lesson on this topic, followed by **EXACTLY 20 well-crafted quiz questions** strictly calibrated to **${meta.label} (${meta.cefr})**.

CRITICAL RULES:
1. Keep the difficulty strictly matched to **${meta.label}**:
   - If Dasar (A1–A2): short, clear everyday sentences; do NOT introduce advanced clauses, inversion, or C1 vocabulary.
   - If Menengah (B1–B2): practical everyday/campus communication sentences with realistic intermediate traps.
   - If Lanjut (C1): nuanced formal/academic structures with sharp minimal-pair traps.
2. MANDATORY 6-TYPE VARIETY ACROSS THE 20 QUESTIONS (INTERLEAVE THEM, do NOT group identical types back-to-back):
   - 5 questions type "fill_blank": Fill in a varied blank inside a natural sentence (mix verbs, auxiliaries, prepositions, adverbs, connectors, and contextual vocabulary words — NOT only the same verb slot!).
   - 3 questions type "synonym_antonym": Ask for the closest SYNONYM or opposite ANTONYM of a word/expression taken from the lesson sentences.
   - 3 questions type "en_to_id": Give a natural English sentence applying the lesson topic and ask for the most accurate Bahasa Indonesia translation.
   - 3 questions type "id_to_en": Give a natural Bahasa Indonesia sentence and ask for the most grammatically correct English translation.
   - 3 questions type "definition_en": Either ask which English definition best describes a word/phrase from the lesson, OR give an English definition and ask which word matches it.
   - 3 questions type "error_check": Spot the ONLY grammatically correct sentence among 4 close options.
   Set each quiz item's "type" field to exactly one of: "fill_blank", "synonym_antonym", "en_to_id", "id_to_en", "definition_en", "error_check".
3. KEEP EVERY QUIZ OPTION CONCISE (ideally 2–9 words, strictly UNDER 54 characters per option) so every option displays cleanly inside Telegram inline buttons without getting cut off.
4. Make all 4 options (A, B, C, D) plausible for that level — avoid silly/unrelated options.
5. Every "answer" MUST exactly match one string inside "options".
6. Write every quiz "explanation" in RICH, DETAILED, EASY-TO-UNDERSTAND Bahasa Indonesia using these 3 concise lines separated by "\\n":
   - Arti: "<terjemahan singkat kalimat soal lengkap dengan jawaban benar>"
   - • Kenapa benar: jelaskan aturan/pola grammar spesifik yang berlaku.
   - • Kenapa salah: jelaskan singkat mengapa opsi pengecoh lain keliru (sebutkan kata/frasa opsinya, JANGAN sebut huruf "Opsi A/B/C/D" karena urutan opsi diacak).
7. Balance the correct answer evenly across positions A, B, C, and D.`;

  try {
    const raw = await generateTextWithGemini({
      systemInstruction: 'You are an expert English Grammar educator for Indonesian learners. Return strictly valid JSON matching the schema.',
      input: prompt,
      model: 'gemini-helium',
      expectJson: true,
      jsonSchema: GRAMMAR_SCHEMA,
      thinkingLevel: 'minimal',
      timeoutMs: 22000,
      totalTimeoutMs: 24000
    });
    const parsed = extractJsonFromText(raw);
    if (parsed?.topic && Array.isArray(parsed.quizzes) && parsed.quizzes.length >= 15) {
      const quizzes = balanceQuizItems(parsed.quizzes.slice(0, 25), `${todayKey}:grammar:${level}:${activeTheme}`);
      return res.status(200).json({
        ...parsed,
        topic: parsed.topic || activeTheme,
        level,
        levelLabel: meta.label,
        ...roadmapMeta,
        quizzes,
        source: 'ai'
      });
    }
  } catch (err) {
    console.warn(`[Grammar ${level} AI Fallback]:`, err?.message || err);
  }

  const fb = getFallbackForLevel(level, todayKey, activeTheme, roadmap.learnedTopics);
  const fbRoadmap = pickNextGrammarTopic(level, {
    excludeTopics: roadmap.learnedTopics,
    requestedTopic: fb.topic || activeTheme
  });
  return res.status(200).json({
    ...fb,
    topicIndex: fbRoadmap.topicIndex,
    totalTopics: fbRoadmap.totalTopics,
    completedCount: fbRoadmap.completedCount,
    learnedTopics: fbRoadmap.learnedTopics,
    nextRecommendedTopic: fbRoadmap.nextRecommendedTopic,
    nextRecommendedLevel: fbRoadmap.nextRecommendedLevel,
    nextRecommendedLevelLabel: fbRoadmap.nextRecommendedLevelLabel,
    levelCompleted: fbRoadmap.levelCompleted
  });
}
