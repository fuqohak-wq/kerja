import { balanceQuizItems } from '../dailyLessonLock.js';

function makeDasarSimplePresent(todayKey) {
  return {
    level: 'dasar',
    levelLabel: 'Dasar (A1–A2)',
    topic: 'Simple Present Tense (Kebiasaan & Fakta Sehari-hari)',
    explanation: 'Simple Present Tense dipakai untuk menyatakan kebiasaan rutin, jadwal tetap, dan fakta umum. Kata kuncinya sederhana: subjek tunggal (he, she, it) menambahkan -s/-es pada kata kerja positif, sedangkan kalimat negatif dan tanya memakai do/does dan kata kerja kembali ke bentuk dasar (V1).',
    formula: '(+) S + V1(s/es)  |  (-) S + do/does + not + V1  |  (?) Do/Does + S + V1?',
    examples: [
      { en: 'I teach two English classes every Monday.', id: 'Saya mengajar dua kelas bahasa Inggris setiap hari Senin.' },
      { en: 'She arrives at campus before 8 a.m.', id: 'Dia tiba di kampus sebelum jam 8 pagi.' },
      { en: 'They do not drink coffee at night.', id: 'Mereka tidak minum kopi pada malam hari.' }
    ],
    usageNotes: 'Kesalahan yang paling sering terjadi: menulis "She don\'t" (seharusnya "She doesn\'t") atau tetap menambah -s setelah "does" (salah: "Does he teaches?", benar: "Does he teach?").',
    quizzes: balanceQuizItems([
      {
        question: 'My colleague _____ to campus by motorcycle every morning.',
        options: ['goes', 'go', 'going', 'is go'],
        answer: 'goes',
        explanation: 'Arti: "Rekan saya pergi ke kampus naik motor setiap pagi."\n• Kenapa benar: "My colleague" adalah subjek tunggal (= he/she) dan ada keterangan rutin "every morning". Kata kerja "go" ditambah -es menjadi "goes".\n• Kenapa salah: "go" untuk subjek jamak/I/you/we/they; "going" butuh to be; "is go" tidak baku dalam bahasa Inggris.'
      },
      {
        question: 'Students _____ usually study in the library on Sundays.',
        options: ["don't", "doesn't", "isn't", "not"],
        answer: "don't",
        explanation: 'Arti: "Para mahasiswa biasanya tidak belajar di perpustakaan pada hari Minggu."\n• Kenapa benar: Subjek jamak "Students" (= they) memakai kata bantu negatif "don\'t" + V1 ("study").\n• Kenapa salah: "doesn\'t" hanya untuk he/she/it; "isn\'t" tidak dipakai langsung sebelum kata kerja dasar "study"; "not" tidak bisa berdiri sendiri.'
      },
      {
        question: '_____ your brother work in Jakarta?',
        options: ['Does', 'Do', 'Is', 'Are'],
        answer: 'Does',
        explanation: 'Arti: "Apakah saudara laki-lakimu bekerja di Jakarta?"\n• Kenapa benar: Karena ada kata kerja utama "work" dan subjek tunggal "your brother" (= he), kalimat tanya wajib diawali "Does".\n• Kenapa salah: "Do" untuk I/you/we/they atau subjek jamak; "Is/Are" hanya dipakai bila tidak ada kata kerja V1 (atau untuk V-ing/kata sifat).'
      },
      {
        question: 'The sun _____ in the east every day.',
        options: ['rises', 'rise', 'rising', 'is rise'],
        answer: 'rises',
        explanation: 'Arti: "Matahari terbit di timur setiap hari."\n• Kenapa benar: Ini fakta umum (Simple Present). Subjek tunggal "The sun" (= it) membutuhkan tambahan -s: "rises".\n• Kenapa salah: "rise" tanpa -s untuk subjek jamak; "rising" kurang to be; "is rise" struktur tidak gramatikal.'
      },
      {
        question: 'She _____ not like very spicy food.',
        options: ['does', 'do', 'is', 'has'],
        answer: 'does',
        explanation: 'Arti: "Dia tidak suka makanan yang sangat pedas."\n• Kenapa benar: Pola negatif Simple Present untuk "she" adalah "she + does + not + V1 (like)".\n• Kenapa salah: "do" bukan pasangan "she"; "is not like" salah karena "like" adalah kata kerja aktif; "has not" harus diikuti V3.'
      },
      {
        question: 'We _____ breakfast together at seven o\'clock.',
        options: ['have', 'has', 'having', 'are have'],
        answer: 'have',
        explanation: 'Arti: "Kami sarapan bersama pukul tujuh."\n• Kenapa benar: Subjek "we" selalu berpasangan dengan bentuk dasar "have" (idiom "have breakfast").\n• Kenapa salah: "has" hanya untuk he/she/it; "having" tidak lengkap tanpa to be; "are have" salah karena "have" di sini bukan passive/V-ing.'
      },
      {
        question: 'Does Budi _____ English at home?',
        options: ['practice', 'practices', 'practiced', 'practicing'],
        answer: 'practice',
        explanation: 'Arti: "Apakah Budi berlatih bahasa Inggris di rumah?"\n• Kenapa benar: Setelah kata bantu "Does", tanda orang ketiga tunggal sudah terwakili oleh "Does", jadi kata kerja kembali ke V1 dasar: "practice".\n• Kenapa salah: "practices" adalah dobel -s (kesalahan paling umum!); "practiced" adalah lampau; "practicing" butuh "is".'
      },
      {
        question: 'I _____ always tired after a three-hour meeting.',
        options: ['am', 'is', 'are', 'do'],
        answer: 'am',
        explanation: 'Arti: "Saya selalu lelah setelah rapat tiga jam."\n• Kenapa benar: "Tired" adalah kata sifat (bukan kata kerja). Kalimat nominal dengan subjek "I" wajib memakai to be "am".\n• Kenapa salah: "is" untuk he/she/it; "are" untuk you/we/they; "do" hanya untuk kalimat yang punya kata kerja utama.'
      },
      {
        question: 'Our department _____ a seminar every semester.',
        options: ['holds', 'hold', 'holding', 'is hold'],
        answer: 'holds',
        explanation: 'Arti: "Jurusan kami mengadakan seminar setiap semester."\n• Kenapa benar: "Our department" adalah satu kesatuan (subjek tunggal = it), sehingga kata kerjanya "holds".\n• Kenapa salah: "hold" untuk subjek jamak; "holding" butuh to be; "is hold" tidak baku.'
      },
      {
        question: '_____ they live near the university?',
        options: ['Do', 'Does', 'Are', 'Is'],
        answer: 'Do',
        explanation: 'Arti: "Apakah mereka tinggal dekat universitas?"\n• Kenapa benar: Subjek "they" + kata kerja utama "live" memakai kata bantu tanya "Do".\n• Kenapa salah: "Does" hanya untuk subjek tunggal; "Are/Is" tidak boleh langsung dipasangkan dengan kata kerja dasar "live".'
      },
      {
        question: 'He never _____ late to morning lectures.',
        options: ['comes', 'come', 'coming', 'do come'],
        answer: 'comes',
        explanation: 'Arti: "Dia tidak pernah datang terlambat ke kuliah pagi."\n• Kenapa benar: Meski ada kata negatif "never", secara bentuk kalimat ini tetap positif untuk subjek tunggal "he", sehingga tetap memakai "comes".\n• Kenapa salah: "come" kehilangan -s; "coming" tanpa to be; "do come" salah untuk "he" (dan tidak lazim dengan "never").'
      },
      {
        question: 'Water _____ at 100 degrees Celsius.',
        options: ['boils', 'boil', 'boiling', 'is boil'],
        answer: 'boils',
        explanation: 'Arti: "Air mendidih pada 100 derajat Celsius."\n• Kenapa benar: Fakta ilmiah selalu memakai Simple Present. "Water" adalah benda tak terhitung (dianggap tunggal) -> "boils".\n• Kenapa salah: "boil" tanpa -s salah untuk subjek tunggal; "boiling" dan "is boil" tidak gramatikal.'
      },
      {
        question: 'My parents _____ in Surabaya.',
        options: ['live', 'lives', 'living', 'are live'],
        answer: 'live',
        explanation: 'Arti: "Orang tua saya tinggal di Surabaya."\n• Kenapa benar: "My parents" berarti ayah dan ibu (jamak = they), jadi kata kerjanya "live" tanpa -s.\n• Kenapa salah: "lives" khusus subjek tunggal; "living" butuh to be; "are live" tidak tepat.'
      },
      {
        question: 'Choose the correct sentence:',
        options: ["She doesn't eat meat.", "She don't eat meat.", "She doesn't eats meat.", "She not eats meat."],
        answer: "She doesn't eat meat.",
        explanation: 'Arti: "Dia tidak makan daging."\n• Kenapa benar: Pola negatif subjek tunggal: She + doesn\'t + V1 dasar ("eat").\n• Kenapa salah: "don\'t" tidak cocok untuk "she"; "doesn\'t eats" salah karena ada dobel -s; "She not eats" kehilangan kata bantu "does".'
      },
      {
        question: 'The library _____ at 8 a.m. every weekday.',
        options: ['opens', 'open', 'opening', 'do open'],
        answer: 'opens',
        explanation: 'Arti: "Perpustakaan buka pukul 8 pagi setiap hari kerja."\n• Kenapa benar: Jadwal tetap memakai Simple Present. Subjek tunggal "The library" -> "opens".\n• Kenapa salah: "open" untuk jamak; "opening" butuh "is"; "do open" tidak sesuai subjek tunggal.'
      },
      {
        question: 'What time _____ your class start?',
        options: ['does', 'do', 'is', 'are'],
        answer: 'does',
        explanation: 'Arti: "Jam berapa kelasmu mulai?"\n• Kenapa benar: Ada kata kerja utama "start" dengan subjek tunggal "your class" (= it), sehingga kata bantunya "does".\n• Kenapa salah: "do" untuk subjek jamak; "is/are" tidak dipakai bersama V1 "start".'
      },
      {
        question: 'Children _____ to play outside in the afternoon.',
        options: ['love', 'loves', 'loving', 'is love'],
        answer: 'love',
        explanation: 'Arti: "Anak-anak suka bermain di luar pada sore hari."\n• Kenapa benar: "Children" adalah bentuk jamak tidak beraturan dari "child" (= they), sehingga kata kerjanya "love" tanpa -s.\n• Kenapa salah: "loves" khusus subjek tunggal ("A child loves"); "loving" dan "is love" tidak baku.'
      },
      {
        question: 'Rina _____ her email every evening.',
        options: ['checks', 'check', 'checking', 'is check'],
        answer: 'checks',
        explanation: 'Arti: "Rina memeriksa emailnya setiap sore/malam."\n• Kenapa benar: Subjek tunggal "Rina" + kebiasaan rutin ("every evening") -> tambahkan -s menjadi "checks".\n• Kenapa salah: "check" tanpa -s salah untuk "Rina"; "checking" butuh "is"; "is check" salah pola.'
      },
      {
        question: 'I _____ understand this question yet.',
        options: ["don't", "doesn't", "am not", "not"],
        answer: "don't",
        explanation: 'Arti: "Saya belum mengerti pertanyaan ini."\n• Kenapa benar: Subjek "I" pada kalimat negatif yang punya kata kerja utama ("understand") selalu memakai "don\'t".\n• Kenapa salah: "doesn\'t" hanya untuk he/she/it; "am not" hanya untuk kata sifat/benda/V-ing; "not" tidak boleh berdiri sendiri.'
      },
      {
        question: 'Choose the sentence with NO grammar mistake:',
        options: ['He washes his car every Sunday.', 'He wash his car every Sunday.', 'He washs his car every Sunday.', 'He does washes his car every Sunday.'],
        answer: 'He washes his car every Sunday.',
        explanation: 'Arti: "Dia mencuci mobilnya setiap hari Minggu."\n• Kenapa benar: Kata kerja berakhiran -sh/-ch/-s/-x/-o wajib ditambah -es (bukan sekadar -s) untuk he/she/it -> "washes".\n• Kenapa salah: "wash" kurang -es; "washs" salah ejaan; "does washes" salah karena setelah "does" tidak boleh ada -es lagi.'
      }
    ], `${todayKey}:grammar:dasar:0`),
    source: 'fallback'
  };
}

function makeDasarSimplePast(todayKey) {
  return {
    level: 'dasar',
    levelLabel: 'Dasar (A1–A2)',
    topic: 'Simple Past Tense (Kegiatan Lampau: V2 & did)',
    explanation: 'Simple Past Tense dipakai untuk kegiatan yang sudah selesai terjadi di masa lalu (tanda waktu: yesterday, last week, two days ago, in 2022). Pada kalimat positif pakai kata kerja bentuk kedua (V2). Saat berubah menjadi negatif atau tanya, gunakan "did" dan kata kerja WAJIB kembali ke bentuk dasar (V1).',
    formula: '(+) S + V2  |  (-) S + did + not + V1  |  (?) Did + S + V1?',
    examples: [
      { en: 'I visited my parents last weekend.', id: 'Saya mengunjungi orang tua saya akhir pekan lalu.' },
      { en: 'She did not attend the meeting yesterday.', id: 'Dia tidak menghadiri rapat kemarin.' },
      { en: 'Did you finish the homework last night?', id: 'Apakah kamu menyelesaikan PR tadi malam?' }
    ],
    usageNotes: 'Jebakan paling sering: menulis "Did you went?" atau "I didn\'t saw". Ingat, begitu muncul "did/didn\'t", kata kerja langsung kembali ke V1 ("Did you go?", "I didn\'t see").',
    quizzes: balanceQuizItems([
      {
        question: 'We _____ a great documentary about history last night.',
        options: ['watched', 'watch', 'watching', 'are watch'],
        answer: 'watched',
        explanation: 'Arti: "Kami menonton film dokumenter sejarah yang bagus tadi malam."\n• Kenapa benar: Penanda waktu "last night" menunjukkan masa lampau yang selesai, jadi gunakan V2 dari "watch" yaitu "watched".\n• Kenapa salah: "watch" untuk masa kini; "watching" butuh to be ("were watching"); "are watch" tidak baku.'
      },
      {
        question: 'She _____ not come to campus yesterday because of rain.',
        options: ['did', 'does', 'was', 'has'],
        answer: 'did',
        explanation: 'Arti: "Dia tidak datang ke kampus kemarin karena hujan."\n• Kenapa benar: Kalimat negatif lampau dengan kata kerja utama "come" memakai "did + not + V1".\n• Kenapa salah: "does" untuk masa kini; "was" tidak dipakai langsung dengan V1 "come"; "has" untuk Present Perfect (butuh V3).'
      },
      {
        question: 'Did you _____ your umbrella in the classroom?',
        options: ['leave', 'left', 'leaving', 'leaves'],
        answer: 'leave',
        explanation: 'Arti: "Apakah kamu meninggalkan payungmu di ruang kelas?"\n• Kenapa benar: Setelah kata bantu "Did", kata kerja wajib kembali ke bentuk dasar (V1): "leave".\n• Kenapa salah: "left" adalah V2 (dobel lampau!); "leaving" butuh was/were; "leaves" untuk Simple Present.'
      },
      {
        question: 'My father _____ a new laptop two days ago.',
        options: ['bought', 'buy', 'buys', 'buyed'],
        answer: 'bought',
        explanation: 'Arti: "Ayah saya membeli laptop baru dua hari lalu."\n• Kenapa benar: "Two days ago" = Simple Past. "Buy" adalah kata kerja tak beraturan (irregular verb), jadi V2-nya "bought".\n• Kenapa salah: "buy/buys" bukan lampau; "buyed" bentuk yang tidak ada dalam bahasa Inggris.'
      },
      {
        question: 'They _____ very happy after winning the competition.',
        options: ['were', 'was', 'did', 'are'],
        answer: 'were',
        explanation: 'Arti: "Mereka sangat senang setelah memenangkan lomba."\n• Kenapa benar: "Happy" adalah kata sifat (kalimat nominal). Untuk subjek jamak "they" di masa lampau, gunakan to be "were".\n• Kenapa salah: "was" hanya untuk I/he/she/it; "did" butuh kata kerja utama; "are" untuk masa sekarang.'
      },
      {
        question: 'I _____ to Bali with my family in 2021.',
        options: ['went', 'go', 'goes', 'gone'],
        answer: 'went',
        explanation: 'Arti: "Saya pergi ke Bali bersama keluarga pada tahun 2021."\n• Kenapa benar: Tahun lampau spesifik "in 2021" memakai V2 dari "go", yaitu "went".\n• Kenapa salah: "go/goes" masa sekarang; "gone" adalah V3 (membutuhkan have/has).'
      },
      {
        question: 'Choose the ONLY correct negative sentence:',
        options: ["He didn't eat breakfast this morning.", "He didn't ate breakfast this morning.", "He doesn't ate breakfast this morning.", "He wasn't eat breakfast this morning."],
        answer: "He didn't eat breakfast this morning.",
        explanation: 'Arti: "Dia tidak sarapan pagi tadi."\n• Kenapa benar: Pola negatif lampau: S + didn\'t + V1 ("eat").\n• Kenapa salah: "didn\'t ate" dobel lampau; "doesn\'t ate" mencampur present dan past; "wasn\'t eat" salah karena "eat" adalah kata kerja aktif.'
      },
      {
        question: 'The lecturer _____ clearly during yesterday\'s seminar.',
        options: ['spoke', 'speak', 'speaks', 'speaked'],
        answer: 'spoke',
        explanation: 'Arti: "Dosen itu berbicara dengan jelas selama seminar kemarin."\n• Kenapa benar: "Yesterday" -> V2 irregular dari "speak" adalah "spoke".\n• Kenapa salah: "speak/speaks" present tense; "speaked" tidak baku.'
      },
      {
        question: 'Where _____ you go last Sunday?',
        options: ['did', 'do', 'were', 'was'],
        answer: 'did',
        explanation: 'Arti: "Ke mana kamu pergi hari Minggu lalu?"\n• Kenapa benar: Pertanyaan masa lalu ("last Sunday") dengan kata kerja utama "go" memakai "did".\n• Kenapa salah: "do" untuk masa kini; "were/was" tidak dipakai bersama V1 "go".'
      },
      {
        question: 'She _____ late to the first class this morning.',
        options: ['was', 'were', 'did', 'is'],
        answer: 'was',
        explanation: 'Arti: "Dia terlambat ke kelas pertama pagi tadi."\n• Kenapa benar: "Late" kata sifat, subjek tunggal "she", waktu sudah lewat -> "was".\n• Kenapa salah: "were" untuk jamak/you; "did" butuh verb utama; "is" untuk masa sekarang.'
      },
      {
        question: 'We _____ our report before the deadline last Friday.',
        options: ['finished', 'finish', 'finishing', 'finishes'],
        answer: 'finished',
        explanation: 'Arti: "Kami menyelesaikan laporan kami sebelum tenggat Jumat lalu."\n• Kenapa benar: "Last Friday" memakai regular V2 "finished" (tambah -ed).\n• Kenapa salah: "finish/finishes" masa kini; "finishing" kurang to be.'
      },
      {
        question: 'Budi _____ me an email an hour ago.',
        options: ['sent', 'send', 'sends', 'sended'],
        answer: 'sent',
        explanation: 'Arti: "Budi mengirim saya sebuah email satu jam lalu."\n• Kenapa benar: "An hour ago" -> V2 irregular dari "send" adalah "sent".\n• Kenapa salah: "send/sends" bukan lampau; "sended" bentuk salah (tidak baku).'
      },
      {
        question: 'Did they _____ the museum when they visited Yogyakarta?',
        options: ['visit', 'visited', 'visiting', 'visits'],
        answer: 'visit',
        explanation: 'Arti: "Apakah mereka mengunjungi museum saat berlibur ke Yogyakarta?"\n• Kenapa benar: Sudah ada "Did" di awal kalimat tanya, maka verb kembali ke V1 "visit".\n• Kenapa salah: "visited" dobel lampau; "visiting" butuh to be; "visits" tidak pernah dipakai setelah "did".'
      },
      {
        question: 'It _____ heavily throughout last night.',
        options: ['rained', 'rain', 'rains', 'raining'],
        answer: 'rained',
        explanation: 'Arti: "Hujan turun deras sepanjang tadi malam."\n• Kenapa benar: "Last night" membutuhkan V2 "rained".\n• Kenapa salah: "rain/rains" masa kini; "raining" kurang to be "was".'
      },
      {
        question: 'I _____ the key on the table five minutes ago.',
        options: ['put', 'putted', 'puts', 'putting'],
        answer: 'put',
        explanation: 'Arti: "Saya menaruh kunci itu di atas meja lima menit lalu."\n• Kenapa benar: "Put" termasuk kata kerja irregular yang V1, V2, dan V3-nya sama persis: "put".\n• Kenapa salah: "putted" tidak digunakan; "puts" untuk Simple Present; "putting" butuh to be.'
      },
      {
        question: 'My sister _____ English at university from 2018 to 2022.',
        options: ['studied', 'study', 'studies', 'studyed'],
        answer: 'studied',
        explanation: 'Arti: "Kakak/adik perempuan saya belajar bahasa Inggris di universitas dari 2018 sampai 2022."\n• Kenapa benar: Periode sudah selesai -> V2 dari "study" (konsonan + y berubah jadi -ied) yaitu "studied".\n• Kenapa salah: "study/studies" present; "studyed" salah ejaan.'
      },
      {
        question: 'We _____ not tired after the short walk.',
        options: ['were', 'did', 'was', 'are'],
        answer: 'were',
        explanation: 'Arti: "Kami tidak merasa lelah setelah jalan santai."\n• Kenapa benar: "Tired" adalah kata sifat (bukan verb), subjek "we" (jamak) di masa lalu -> "were".\n• Kenapa salah: "did" tidak boleh diikuti kata sifat; "was" untuk tunggal; "are" masa sekarang.'
      },
      {
        question: 'He _____ his glasses at the cafe yesterday.',
        options: ['forgot', 'forget', 'forgets', 'forgetted'],
        answer: 'forgot',
        explanation: 'Arti: "Dia melupakan kacamatanya di kafe kemarin."\n• Kenapa benar: V2 irregular dari "forget" adalah "forgot".\n• Kenapa salah: "forget/forgets" masa kini; "forgetted" tidak baku.'
      },
      {
        question: 'When _____ you arrive in Bandung?',
        options: ['did', 'do', 'were', 'have'],
        answer: 'did',
        explanation: 'Arti: "Kapan kamu tiba di Bandung?"\n• Kenapa benar: Menanyakan waktu lampau dengan kata kerja "arrive" -> gunakan "did".\n• Kenapa salah: "do" untuk kebiasaan rutin; "were" tidak dipasangkan dengan V1 "arrive"; "have" tidak cocok dengan "When" untuk titik waktu lampau.'
      },
      {
        question: 'Choose the sentence with NO grammar mistake:',
        options: ['She drank two glasses of water after jogging.', 'She drinked two glasses of water after jogging.', 'She did drank two glasses of water after jogging.', 'She drunk two glasses of water after jogging.'],
        answer: 'She drank two glasses of water after jogging.',
        explanation: 'Arti: "Dia minum dua gelas air setelah jogging."\n• Kenapa benar: Urutan irregular verb: drink (V1) – drank (V2) – drunk (V3). Kalimat positif lampau memakai V2 "drank".\n• Kenapa salah: "drinked" tidak ada; "did drank" dobel lampau; "drunk" adalah V3 (butuh have/has).'
      }
    ], `${todayKey}:grammar:dasar:1`),
    source: 'fallback'
  };
}

function makeDasarPresentContinuous(todayKey) {
  return {
    level: 'dasar',
    levelLabel: 'Dasar (A1–A2)',
    topic: 'Present Continuous Tense (Sedang Berlangsung: am/is/are + V-ing)',
    explanation: 'Present Continuous Tense digunakan untuk kejadian yang SEDANG berlangsung tepat saat kita berbicara (tanda waktu: now, right now, at the moment, Look!, Listen!). Polanya wajib punya pasangan lengkap: to be (am/is/are) + kata kerja berakhiran -ing.',
    formula: '(+) S + am/is/are + V-ing  |  (-) S + am/is/are + not + V-ing  |  (?) Am/Is/Are + S + V-ing?',
    examples: [
      { en: 'I am reading a new article right now.', id: 'Saya sedang membaca artikel baru sekarang.' },
      { en: 'Look! The students are discussing the topic.', id: 'Lihat! Para mahasiswa sedang mendiskusikan topik itu.' },
      { en: 'He is not sleeping; he is working on his laptop.', id: 'Dia tidak sedang tidur; dia sedang bekerja di laptopnya.' }
    ],
    usageNotes: 'Hati-hati dengan kata kerja keadaan (stative verbs) seperti know, like, want, believe, understand — kata-kata ini biasanya TIDAK memakai bentuk -ing (salah: "I am knowing him", benar: "I know him").',
    quizzes: balanceQuizItems([
      {
        question: 'Look! The baby _____ peacefully on the sofa.',
        options: ['is sleeping', 'sleeps', 'sleeping', 'are sleeping'],
        answer: 'is sleeping',
        explanation: 'Arti: "Lihat! Bayi itu sedang tidur nyenyak di sofa."\n• Kenapa benar: Kata "Look!" menandakan kejadian berlangsung saat ini, dan subjek "The baby" tunggal -> "is sleeping".\n• Kenapa salah: "sleeps" untuk kebiasaan rutin; "sleeping" kehilangan to be "is"; "are sleeping" untuk subjek jamak.'
      },
      {
        question: 'I _____ an email to the dean right now.',
        options: ['am writing', 'write', 'writing', 'is writing'],
        answer: 'am writing',
        explanation: 'Arti: "Saya sedang menulis email kepada dekan sekarang."\n• Kenapa benar: "Right now" -> Present Continuous. Subjek "I" selalu berpasangan dengan "am" + "writing".\n• Kenapa salah: "write" kebiasaan; "writing" tanpa "am"; "is writing" bukan pasangan "I".'
      },
      {
        question: 'They _____ football in the yard at the moment.',
        options: ['are playing', 'is playing', 'play', 'plays'],
        answer: 'are playing',
        explanation: 'Arti: "Mereka sedang bermain sepak bola di halaman saat ini."\n• Kenapa benar: "At the moment" = sedang berlangsung. Subjek jamak "they" memakai "are playing".\n• Kenapa salah: "is playing" untuk tunggal; "play/plays" untuk kebiasaan.'
      },
      {
        question: 'Be quiet! The students _____ their final exam.',
        options: ['are taking', 'take', 'took', 'is taking'],
        answer: 'are taking',
        explanation: 'Arti: "Harap tenang! Para mahasiswa sedang mengerjakan ujian akhir mereka."\n• Kenapa benar: "Be quiet!" memberi konteks kejadian sedang berlangsung detik ini, dan "students" jamak -> "are taking".\n• Kenapa salah: "take" rutinitas; "took" lampau; "is taking" untuk subjek tunggal.'
      },
      {
        question: 'She _____ not listening to music; she is studying.',
        options: ['is', 'are', 'does', 'do'],
        answer: 'is',
        explanation: 'Arti: "Dia tidak sedang mendengarkan musik; dia sedang belajar."\n• Kenapa benar: Sebelum V-ing ("listening") dengan subjek "she", to be yang tepat adalah "is".\n• Kenapa salah: "are" untuk jamak; "does/do" hanya dipakai bersama V1 dasar (listen), bukan V-ing.'
      },
      {
        question: '_____ you waiting for the bus?',
        options: ['Are', 'Do', 'Is', 'Am'],
        answer: 'Are',
        explanation: 'Arti: "Apakah kamu sedang menunggu bus?"\n• Kenapa benar: Ada V-ing "waiting" dan subjek "you" -> kalimat tanya diawali "Are".\n• Kenapa salah: "Do" butuh V1 "wait"; "Is" untuk he/she/it; "Am" untuk "I".'
      },
      {
        question: 'Listen! Someone _____ at the door.',
        options: ['is knocking', 'knocks', 'knocking', 'are knocking'],
        answer: 'is knocking',
        explanation: 'Arti: "Dengar! Seseorang sedang mengetuk pintu."\n• Kenapa benar: "Listen!" -> aksi sedang terjadi saat ini. "Someone" selalu dianggap subjek tunggal -> "is knocking".\n• Kenapa salah: "knocks" rutinitas; "knocking" tanpa to be; "are knocking" salah karena "someone" tunggal.'
      },
      {
        question: 'I _____ the answer to that difficult question right now.',
        options: ['know', 'am knowing', 'knowing', 'is knowing'],
        answer: 'know',
        explanation: 'Arti: "Saya tahu jawaban untuk pertanyaan sulit itu sekarang."\n• Kenapa benar: "Know" adalah stative verb (kata kerja pikiran/pengetahuan) yang TIDAK dipakai dalam bentuk -ing. Jadi gunakan Simple Present "know".\n• Kenapa salah: "am knowing" terdengar tidak alami dalam bahasa Inggris baku; "knowing/is knowing" salah struktur.'
      },
      {
        question: 'What _____ he cooking in the kitchen? It smells delicious!',
        options: ['is', 'are', 'does', 'do'],
        answer: 'is',
        explanation: 'Arti: "Apa yang sedang dia masak di dapur? Aromanya enak sekali!"\n• Kenapa benar: Karena diikuti V-ing ("cooking") dan subjek "he", gunakan to be "is".\n• Kenapa salah: "are" untuk jamak; "does/do" hanya untuk V1 dasar.'
      },
      {
        question: 'We _____ ready for the trip — we are packing our bags now.',
        options: ['are getting', 'get', 'getting', 'is getting'],
        answer: 'are getting',
        explanation: 'Arti: "Kami sedang bersiap-siap untuk perjalanan — kami sedang mengemas tas sekarang."\n• Kenapa benar: Proses yang sedang berjalan sekarang dengan subjek "we" memakai "are getting".\n• Kenapa salah: "get" rutinitas; "getting" butuh to be; "is getting" salah untuk "we".'
      },
      {
        question: 'My friend _____ in a hotel this week while his house is renovated.',
        options: ['is staying', 'stays', 'staying', 'are staying'],
        answer: 'is staying',
        explanation: 'Arti: "Teman saya sedang menginap di hotel minggu ini sementara rumahnya direnovasi."\n• Kenapa benar: Present Continuous juga dipakai untuk situasi sementara ("this week") -> "is staying".\n• Kenapa salah: "stays" untuk tempat tinggal permanen; "staying" tanpa to be; "are staying" salah untuk tunggal.'
      },
      {
        question: 'Please take an umbrella; it _____ outside right now.',
        options: ['is raining', 'rains', 'rained', 'rain'],
        answer: 'is raining',
        explanation: 'Arti: "Tolong bawa payung; di luar sedang hujan sekarang."\n• Kenapa benar: "Right now" menandakan hujan sedang berlangsung -> "is raining".\n• Kenapa salah: "rains" kebiasaan; "rained" lampau; "rain" tanpa -s dan bukan continuous.'
      },
      {
        question: 'She _____ a blue jacket today.',
        options: ['is wearing', 'wear', 'wearing', 'are wearing'],
        answer: 'is wearing',
        explanation: 'Arti: "Dia sedang mengenakan jaket biru hari ini."\n• Kenapa benar: Pakaian yang dipakai hari ini memakai Present Continuous "is wearing".\n• Kenapa salah: "wear" kurang -s dan bukan continuous; "wearing" tanpa to be; "are wearing" untuk jamak.'
      },
      {
        question: 'Choose the correct spelling of the V-ing form of "run":',
        options: ['running', 'runing', 'runnging', 'runn'],
        answer: 'running',
        explanation: 'Arti: "running" = sedang berlari.\n• Kenapa benar: Kata kerja satu suku kata berpola konsonan–vokal–konsonan (r-u-n) menggandakan konsonan terakhir sebelum -ing -> "running".\n• Kenapa salah: "runing" kurang satu huruf "n"; opsi lain salah ejaan.'
      },
      {
        question: 'The teacher _____ the new grammar topic on the board now.',
        options: ['is explaining', 'explains', 'explain', 'explaining'],
        answer: 'is explaining',
        explanation: 'Arti: "Guru itu sedang menjelaskan topik grammar baru di papan tulis sekarang."\n• Kenapa benar: Subjek tunggal "The teacher" + "now" -> "is explaining".\n• Kenapa salah: "explains" rutinitas; "explain" kurang -s; "explaining" kurang to be "is".'
      },
      {
        question: 'Are the laptops _____ properly right now?',
        options: ['working', 'work', 'worked', 'works'],
        answer: 'working',
        explanation: 'Arti: "Apakah laptop-laptop itu berfungsi dengan baik sekarang?"\n• Kenapa benar: Kalimat tanya sudah diawali "Are", maka kata kerjanya wajib berbentuk V-ing: "working".\n• Kenapa salah: "work/works/worked" tidak boleh dipasangkan dengan "Are" untuk kalimat aktif continuous.'
      },
      {
        question: 'I _____ to drink warm tea this afternoon.',
        options: ['want', 'am wanting', 'wanting', 'is wanting'],
        answer: 'want',
        explanation: 'Arti: "Saya ingin minum teh hangat sore ini."\n• Kenapa benar: "Want" adalah stative verb (keinginan/perasaan), jadi tidak lazim memakai -ing -> cukup "want".\n• Kenapa salah: "am wanting" bukan penggunaan bahasa Inggris yang alami.'
      },
      {
        question: 'Choose the correct spelling of the V-ing form of "sit":',
        options: ['sitting', 'siting', 'sittng', 'siteing'],
        answer: 'sitting',
        explanation: 'Arti: "sitting" = sedang duduk.\n• Kenapa benar: Pola CVC satu suku kata (s-i-t) menggandakan huruf "t" -> "sitting".\n• Kenapa salah: "siting" berbeda arti (menempatkan lokasi), bukan bentuk continuous dari "sit".'
      },
      {
        question: 'Why _____ you laughing so loudly?',
        options: ['are', 'do', 'is', 'did'],
        answer: 'are',
        explanation: 'Arti: "Mengapa kamu tertawa begitu keras?"\n• Kenapa benar: Kata kerja "laughing" (V-ing) dengan subjek "you" wajib memakai to be "are".\n• Kenapa salah: "do/did" hanya untuk V1 dasar; "is" bukan pasangan "you".'
      },
      {
        question: 'Choose the sentence with NO grammar mistake:',
        options: ['They are making a cake in the kitchen right now.', 'They making a cake in the kitchen right now.', 'They are makeing a cake in the kitchen right now.', 'They is making a cake in the kitchen right now.'],
        answer: 'They are making a cake in the kitchen right now.',
        explanation: 'Arti: "Mereka sedang membuat kue di dapur sekarang."\n• Kenapa benar: Kata "make" berakhiran huruf -e sunyi, sehingga huruf -e dihapus sebelum menambah -ing -> "making", dengan pasangan "They are".\n• Kenapa salah: opsi kedua kurang "are"; "makeing" salah ejaan; "They is" salah to be.'
      }
    ], `${todayKey}:grammar:dasar:2`),
    source: 'fallback'
  };
}

function makeDasarArticles(todayKey) {
  return {
    level: 'dasar',
    levelLabel: 'Dasar (A1–A2)',
    topic: 'Articles Dasar (a, an, the, dan tanpa artikel)',
    explanation: 'Artikel menentukan apakah benda yang kita sebut bersifat umum atau sudah jelas/spesifik. Pakai "a" sebelum bunyi konsonan (a book, a university), pakai "an" sebelum bunyi vokal (an apple, an hour), pakai "the" jika benda sudah jelas/unik/pernah disebut, dan TANPA artikel untuk benda jamak/tak terhitung secara umum.',
    formula: 'a + bunyi konsonan  |  an + bunyi vokal (a, i, u, e, o)  |  the + spesifik/unik  |  ∅ + jamak umum',
    examples: [
      { en: 'She bought a book and an umbrella.', id: 'Dia membeli sebuah buku dan sebuah payung.' },
      { en: 'He waited for an hour outside the library.', id: 'Dia menunggu selama satu jam di luar perpustakaan.' },
      { en: 'Coffee is very popular in Indonesia.', id: 'Kopi sangat populer di Indonesia. (umum, tanpa artikel)' }
    ],
    usageNotes: 'Ingat patokan utamanya adalah BUNYI pengucapan, bukan huruf pertama! "University" dibaca /juː.../ (bunyi konsonan y) -> "a university". "Hour" dibaca /aʊər/ (h sunyi, bunyi vokal) -> "an hour".',
    quizzes: balanceQuizItems([
      {
        question: 'I waited for _____ hour at the campus gate.',
        options: ['an', 'a', 'the', 'many'],
        answer: 'an',
        explanation: 'Arti: "Saya menunggu selama satu jam di gerbang kampus."\n• Kenapa benar: Huruf "h" pada "hour" tidak dibaca (silent h), sehingga dimulai bunyi vokal /aʊər/ -> pakai "an".\n• Kenapa salah: "a" hanya untuk bunyi konsonan; "the" mengubah makna jadi jam tertentu; "many" butuh benda jamak "hours".'
      },
      {
        question: 'She teaches at _____ university in Yogyakarta.',
        options: ['a', 'an', 'the', 'some'],
        answer: 'a',
        explanation: 'Arti: "Dia mengajar di sebuah universitas di Yogyakarta."\n• Kenapa benar: "University" diawali bunyi konsonan /juː/ (seperti "y"), sehingga memakai "a", bukan "an".\n• Kenapa salah: "an" khusus bunyi vokal; "the" dipakai jika universitasnya sudah spesifik disebut sebelumnya; "some" tidak untuk tunggal.'
      },
      {
        question: 'Could you close _____ door, please? It is windy.',
        options: ['the', 'a', 'an', 'any'],
        answer: 'the',
        explanation: 'Arti: "Tolong tutup pintunya ya, sedang berangin."\n• Kenapa benar: Pembicara dan pendengar sama-sama tahu pintu mana yang dimaksud (di ruangan itu), jadi wajib pakai "the".\n• Kenapa salah: "a" berarti pintu acak mana saja; "an" salah bunyi; "any" tidak sesuai permintaan spesifik ini.'
      },
      {
        question: '_____ sun rises early in the dry season.',
        options: ['The', 'A', 'An', 'Some'],
        answer: 'The',
        explanation: 'Arti: "Matahari terbit lebih awal pada musim kemarau."\n• Kenapa benar: Karena di bumi kita hanya ada satu matahari (unik), benda unik selalu memakai "The".\n• Kenapa salah: "A/An" seolah ada banyak matahari; "Some" tidak cocok untuk benda tunggal unik.'
      },
      {
        question: 'He eats _____ apple every morning before teaching.',
        options: ['an', 'a', 'the', 'no article'],
        answer: 'an',
        explanation: 'Arti: "Dia makan sebuah apel setiap pagi sebelum mengajar."\n• Kenapa benar: "Apple" benda tunggal yang bisa dihitung dan diawali bunyi vokal /æ/ -> pakai "an".\n• Kenapa salah: "a" salah bunyi; "the" tidak perlu karena belum spesifik apel mana; tanpa artikel salah untuk kata benda tunggal countable.'
      },
      {
        question: 'Budi is _____ honest lecturer respected by students.',
        options: ['an', 'a', 'the', 'few'],
        answer: 'an',
        explanation: 'Arti: "Budi adalah dosen jujur yang dihormati mahasiswa."\n• Kenapa benar: "Honest" dibaca /ˈɒnɪst/ (huruf h sunyi -> bunyi vokal), jadi wajib pakai "an".\n• Kenapa salah: "a" khusus bunyi konsonan; "the" dipakai bila ada penjelas unik; "few" untuk jamak.'
      },
      {
        question: '_____ books are essential for lifelong learning.',
        options: ['(tanpa artikel)', 'A', 'An', 'The'],
        answer: '(tanpa artikel)',
        explanation: 'Arti: "Buku (secara umum) sangat penting untuk belajar sepanjang hayat."\n• Kenapa benar: Saat membicarakan benda jamak secara umum, bahasa Inggris tidak memakai artikel di depannya.\n• Kenapa salah: "A/An" hanya untuk tunggal; "The books" berarti hanya sekelompok buku tertentu saja.'
      },
      {
        question: 'I saw a cat in the garden. _____ cat looked very hungry.',
        options: ['The', 'A', 'An', '(tanpa artikel)'],
        answer: 'The',
        explanation: 'Arti: "Saya melihat seekor kucing di kebun. Kucing itu terlihat sangat lapar."\n• Kenapa benar: Pada kalimat pertama kucing baru disebut ("a cat"). Saat disebut ulang di kalimat kedua, ia sudah spesifik -> pakai "The".\n• Kenapa salah: "A" berarti kucing lain yang berbeda; "An" salah bunyi; tanpa artikel salah untuk benda tunggal countable.'
      },
      {
        question: 'My friend plays _____ guitar every weekend.',
        options: ['the', 'a', 'an', 'some'],
        answer: 'the',
        explanation: 'Arti: "Teman saya bermain gitar setiap akhir pekan."\n• Kenapa benar: Dalam bahasa Inggris, aktivitas memainkan alat musik memakai "play the + nama alat musik" ("play the guitar", "play the piano").\n• Kenapa salah: "a/an" biasanya dipakai jika menunjuk satu unit gitar fisik (misal: "buy a guitar").'
      },
      {
        question: 'We need _____ umbrella because it is raining.',
        options: ['an', 'a', 'the', 'many'],
        answer: 'an',
        explanation: 'Arti: "Kita butuh sebuah payung karena sedang hujan."\n• Kenapa benar: "Umbrella" tunggal dan dimulai bunyi vokal /ʌm-/ -> "an".\n• Kenapa salah: "a" salah bunyi; "many" untuk benda jamak.'
      },
      {
        question: 'She is wearing _____ uniform today.',
        options: ['a', 'an', 'the', 'much'],
        answer: 'a',
        explanation: 'Arti: "Dia memakai seragam hari ini."\n• Kenapa benar: "Uniform" dimulai bunyi konsonan /juː/ (seperti "y"), sehingga memakai "a", bukan "an".\n• Kenapa salah: "an" salah karena bukan bunyi vokal; "much" hanya untuk benda tak terhitung.'
      },
      {
        question: '_____ water is necessary for all living things.',
        options: ['(tanpa artikel)', 'A', 'An', 'The'],
        answer: '(tanpa artikel)',
        explanation: 'Arti: "Air (secara umum) penting bagi semua makhluk hidup."\n• Kenapa benar: "Water" benda tak terhitung (uncountable) yang dibahas secara umum -> tidak pakai artikel.\n• Kenapa salah: "A/An" tidak boleh untuk uncountable; "The water" berarti air tertentu saja (misal air di gelas itu).'
      },
      {
        question: 'He is _____ best student in our English class.',
        options: ['the', 'a', 'an', '(tanpa artikel)'],
        answer: 'the',
        explanation: 'Arti: "Dia adalah mahasiswa terbaik di kelas bahasa Inggris kami."\n• Kenapa benar: Bentuk superlatif (best, tallest, most useful) selalu wajib didahului artikel "the".\n• Kenapa salah: "a/an" atau tanpa artikel membuat kalimat tidak gramatikal di depan superlatif.'
      },
      {
        question: 'Do you have _____ pen I can borrow for a minute?',
        options: ['a', 'an', 'the', 'many'],
        answer: 'a',
        explanation: 'Arti: "Apakah kamu punya pulpen yang bisa kupinjam sebentar?"\n• Kenapa benar: Meminta satu pulpen mana saja (belum spesifik) + bunyi konsonan /p/ -> "a".\n• Kenapa salah: "an" untuk bunyi vokal; "the" hanya jika menunjuk pulpen tertentu; "many" butuh "pens".'
      },
      {
        question: 'We had _____ useful discussion after the seminar.',
        options: ['a', 'an', 'many', '(tanpa artikel)'],
        answer: 'a',
        explanation: 'Arti: "Kami melakukan diskusi yang bermanfaat setelah seminar."\n• Kenapa benar: Kata di belakang artikel adalah "useful" yang berbunyi /juː/ (konsonan), jadi gunakan "a", bukan "an".\n• Kenapa salah: Banyak pelajar terjebak huruf "u" lalu memilih "an" — patokan yang benar adalah bunyi pengucapan!'
      },
      {
        question: 'She wants to become _____ engineer.',
        options: ['an', 'a', 'the', '(tanpa artikel)'],
        answer: 'an',
        explanation: 'Arti: "Dia ingin menjadi seorang insinyur."\n• Kenapa benar: Menyebut profesi tunggal dalam bahasa Inggris wajib memakai "a/an". "Engineer" mulai bunyi vokal /e/ -> "an".\n• Kenapa salah: Tanpa artikel adalah kesalahan umum penutur Indonesia ("become engineer"); "a" salah bunyi.'
      },
      {
        question: 'Please put your bag on _____ table near the window.',
        options: ['the', 'a', 'an', 'many'],
        answer: 'the',
        explanation: 'Arti: "Tolong letakkan tasmu di meja dekat jendela itu."\n• Kenapa benar: Frasa "near the window" memperjelas meja spesifik mana yang dimaksud -> wajib pakai "the".\n• Kenapa salah: "a" terlalu umum karena sudah ada keterangan penjelas lokasi.'
      },
      {
        question: 'I stayed at _____ European hotel during the conference.',
        options: ['a', 'an', 'many', 'few'],
        answer: 'a',
        explanation: 'Arti: "Saya menginap di sebuah hotel Eropa selama konferensi."\n• Kenapa benar: "European" diawali bunyi konsonan /jʊər/ (bunyi "y"), bukan vokal -> pakai "a".\n• Kenapa salah: "an" salah meskipun huruf pertamanya "E".'
      },
      {
        question: 'They eat _____ breakfast at 7 a.m. every day.',
        options: ['(tanpa artikel)', 'a', 'an', 'the'],
        answer: '(tanpa artikel)',
        explanation: 'Arti: "Mereka sarapan pada jam 7 pagi setiap hari."\n• Kenapa benar: Nama waktu makan harian (breakfast, lunch, dinner) secara umum tidak memakai artikel: "have/eat breakfast".\n• Kenapa salah: Menambah "a/the" sebelum "breakfast" tanpa kata sifat penjelas tidak alami dalam bahasa Inggris.'
      },
      {
        question: 'Choose the sentence with NO grammar mistake:',
        options: ['I bought an orange and a banana at the market.', 'I bought a orange and an banana at the market.', 'I bought orange and banana at market.', 'I bought an orange and a banana at market.'],
        answer: 'I bought an orange and a banana at the market.',
        explanation: 'Arti: "Saya membeli sebuah jeruk dan sebuah pisang di pasar."\n• Kenapa benar: "orange" bunyi vokal -> "an"; "banana" bunyi konsonan -> "a"; frasa umum "at the market" memakai "the".\n• Kenapa salah: opsi lain menukar a/an atau menghilangkan artikel wajib pada kata benda tunggal.'
      }
    ], `${todayKey}:grammar:dasar:3`),
    source: 'fallback'
  };
}

function makeDasarPrepositions(todayKey) {
  return {
    level: 'dasar',
    levelLabel: 'Dasar (A1–A2)',
    topic: 'Prepositions of Time & Place (in, on, at)',
    explanation: 'Rumus segitiga mudah untuk mengingat IN – ON – AT:\n• IN (paling luas): bulan, tahun, abad, musim, pagi/siang/sore (in 2025, in May, in the morning), serta negara/kota/ruangan (in Indonesia, in Jakarta, in the room).\n• ON (sedang/permukaan): hari & tanggal (on Monday, on May 5), serta permukaan (on the table, on the wall, on the bus).\n• AT (paling spesifik/titik): jam tepat (at 7 a.m., at night), serta titik lokasi (at home, at campus, at the bus stop).',
    formula: 'IN = luas (tahun/bulan/kota/ruang)  |  ON = hari/tanggal/permukaan  |  AT = jam/titik spesifik',
    examples: [
      { en: 'Our class starts at 8 a.m. on Monday.', id: 'Kelas kita mulai pukul 8 pagi pada hari Senin.' },
      { en: 'She moved to Surabaya in 2022.', id: 'Dia pindah ke Surabaya pada tahun 2022.' },
      { en: 'The book is on the desk in my office.', id: 'Buku itu ada di atas meja di ruang kerja saya.' }
    ],
    usageNotes: 'Pengecualian kecil yang sering diujikan: kita bilang "in the morning / in the afternoon / in the evening", tetapi untuk malam kita bilang "at night" (bukan "in night").',
    quizzes: balanceQuizItems([
      {
        question: 'The meeting will begin _____ 9 o\'clock sharp.',
        options: ['at', 'on', 'in', 'to'],
        answer: 'at',
        explanation: 'Arti: "Rapat akan dimulai tepat pukul 9."\n• Kenapa benar: Jam spesifik selalu memakai preposisi "at" (at 9 o\'clock, at 7:30 a.m.).\n• Kenapa salah: "on" untuk hari/tanggal; "in" untuk bulan/tahun/durasi; "to" berarti arah/menuju.'
      },
      {
        question: 'We have a faculty workshop _____ Friday.',
        options: ['on', 'in', 'at', 'by'],
        answer: 'on',
        explanation: 'Arti: "Kami memiliki lokakarya fakultas pada hari Jumat."\n• Kenapa benar: Semua nama hari (Monday–Sunday) wajib memakai "on".\n• Kenapa salah: "in" untuk periode lebih luas seperti bulan/tahun; "at" untuk jam; "by" berarti paling lambat.'
      },
      {
        question: 'Indonesia gained independence _____ 1945.',
        options: ['in', 'on', 'at', 'for'],
        answer: 'in',
        explanation: 'Arti: "Indonesia merdeka pada tahun 1945."\n• Kenapa benar: Tahun (tanpa tanggal/bulan lengkap) selalu memakai "in".\n• Kenapa salah: "on" hanya jika tanggal lengkapnya disebut (misal "on August 17, 1945"); "at" untuk jam.'
      },
      {
        question: 'Please put the documents _____ the desk.',
        options: ['on', 'in', 'at', 'under'],
        answer: 'on',
        explanation: 'Arti: "Tolong letakkan dokumen-dokumen itu di atas meja."\n• Kenapa benar: Benda yang menempel di permukaan datar (meja, lantai, dinding) memakai "on".\n• Kenapa salah: "in" berarti di dalam ruangan/laci tertutup; "at" menunjukkan titik lokasi secara umum.'
      },
      {
        question: 'I prefer to read quietly _____ night.',
        options: ['at', 'in', 'on', 'for'],
        answer: 'at',
        explanation: 'Arti: "Saya lebih suka membaca dengan tenang pada malam hari."\n• Kenapa benar: "At night" adalah pasangan baku dalam bahasa Inggris (pengecualian dari "in the morning/afternoon/evening").\n• Kenapa salah: "in night" dan "on night" tidak alami dalam bahasa Inggris.'
      },
      {
        question: 'My sister lives _____ Bandung.',
        options: ['in', 'on', 'at', 'from'],
        answer: 'in',
        explanation: 'Arti: "Saudara perempuan saya tinggal di Bandung."\n• Kenapa benar: Nama kota, provinsi, dan negara selalu memakai "in".\n• Kenapa salah: "on" untuk permukaan/nama jalan; "at" untuk alamat nomor rumah/titik spesifik.'
      },
      {
        question: 'The new semester starts _____ September 1st.',
        options: ['on', 'in', 'at', 'of'],
        answer: 'on',
        explanation: 'Arti: "Semester baru dimulai pada 1 September."\n• Kenapa benar: Jika bulan diikuti angka tanggal spesifik ("September 1st"), preposisinya berubah menjadi "on".\n• Kenapa salah: "in" hanya dipakai jika menyebut bulan saja ("in September").'
      },
      {
        question: 'She usually drinks coffee _____ the morning.',
        options: ['in', 'on', 'at', 'to'],
        answer: 'in',
        explanation: 'Arti: "Dia biasanya minum kopi pada pagi hari."\n• Kenapa benar: Bagian hari (morning, afternoon, evening) memakai "in the ...".\n• Kenapa salah: "on" hanya jika digabung hari (misal "on Monday morning"); "at" khusus "at night/noon/midnight".'
      },
      {
        question: 'I will meet you _____ the bus stop.',
        options: ['at', 'in', 'on', 'between'],
        answer: 'at',
        explanation: 'Arti: "Saya akan menemuimu di halte bus."\n• Kenapa benar: Halte bus dipandang sebagai satu titik pertemuan spesifik -> gunakan "at".\n• Kenapa salah: "in" berarti di dalam ruang tertutup; "between" membutuhkan dua objek.'
      },
      {
        question: 'There is a calendar hanging _____ the wall.',
        options: ['on', 'in', 'at', 'under'],
        answer: 'on',
        explanation: 'Arti: "Ada kalender yang tergantung di dinding."\n• Kenapa benar: Dinding adalah permukaan tempat kalender menempel -> selalu pakai "on the wall".\n• Kenapa salah: "in the wall" berarti tertanam di dalam tembok; "at" tidak tepat untuk permukaan.'
      },
      {
        question: 'They are going to Japan _____ August.',
        options: ['in', 'on', 'at', 'by'],
        answer: 'in',
        explanation: 'Arti: "Mereka akan pergi ke Jepang pada bulan Agustus."\n• Kenapa benar: Nama bulan saja (tanpa tanggal) selalu memakai "in".\n• Kenapa salah: "on" butuh tanggal spesifik; "at" untuk jam.'
      },
      {
        question: 'Are you _____ home right now?',
        options: ['at', 'in', 'on', 'to'],
        answer: 'at',
        explanation: 'Arti: "Apakah kamu sedang di rumah sekarang?"\n• Kenapa benar: Ungkapan tetap lokasi adalah "at home" (tanpa "the").\n• Kenapa salah: "in home" dan "on home" tidak baku dalam bahasa Inggris.'
      },
      {
        question: 'The students are waiting _____ the classroom.',
        options: ['in', 'on', 'at', 'off'],
        answer: 'in',
        explanation: 'Arti: "Para mahasiswa sedang menunggu di dalam ruang kelas."\n• Kenapa benar: Ruang kelas adalah ruang tertutup tiga dimensi -> posisi di dalamnya memakai "in".\n• Kenapa salah: "on" berarti di atas permukaan atap/lantai luar.'
      },
      {
        question: 'We have a family dinner _____ Monday evening.',
        options: ['on', 'in', 'at', 'for'],
        answer: 'on',
        explanation: 'Arti: "Kami makan malam keluarga pada Senin malam."\n• Kenapa benar: Begitu ada nama hari ("Monday"), preposisi selalu mengikuti hari yaitu "on", walau diikuti "morning/evening".\n• Kenapa salah: Jebakan klasik! Jangan terpengaruh kata "evening" lalu memilih "in".'
      },
      {
        question: 'My birthday is _____ December 10.',
        options: ['on', 'in', 'at', 'by'],
        answer: 'on',
        explanation: 'Arti: "Ulang tahun saya pada tanggal 10 Desember."\n• Kenapa benar: Tanggal lengkap (bulan + angka tanggal) selalu memakai "on".\n• Kenapa salah: "in" hanya untuk "in December" tanpa tanggal.'
      },
      {
        question: 'She wrote her name _____ the top of the page.',
        options: ['at', 'in', 'on', 'with'],
        answer: 'at',
        explanation: 'Arti: "Dia menulis namanya di bagian paling atas halaman."\n• Kenapa benar: Titik bagian tertentu ("the top/bottom/end of ...") memakai "at" ("at the top of the page").\n• Kenapa salah: "on the page" benar jika tanpa kata "the top of"; di sini fokus ke titik puncak halaman.'
      },
      {
        question: 'I left my phone _____ my bag.',
        options: ['in', 'on', 'at', 'above'],
        answer: 'in',
        explanation: 'Arti: "Saya meninggalkan ponsel saya di dalam tas."\n• Kenapa benar: Tas adalah wadah/tempat tertutup -> bagian dalamnya memakai "in".\n• Kenapa salah: "on" berarti di atas tas (bukan di dalamnya); "above" melayang di atasnya.'
      },
      {
        question: 'The conference takes place _____ Jakarta Convention Center.',
        options: ['at', 'on', 'from', 'of'],
        answer: 'at',
        explanation: 'Arti: "Konferensi itu berlangsung di Jakarta Convention Center."\n• Kenapa benar: Nama gedung/venue acara sebagai lokasi spesifik memakai "at".\n• Kenapa salah: "on" tidak dipakai untuk gedung acara.'
      },
      {
        question: 'He wakes up _____ 5:30 every morning.',
        options: ['at', 'on', 'in', 'for'],
        answer: 'at',
        explanation: 'Arti: "Dia bangun pukul 5:30 setiap pagi."\n• Kenapa benar: Waktu jam tertentu selalu memakai "at".\n• Kenapa salah: "on" untuk hari/tanggal; "in" untuk bulan/tahun.'
      },
      {
        question: 'Choose the sentence with NO grammar mistake:',
        options: ['Our exam is at 10 a.m. on Tuesday in June.', 'Our exam is on 10 a.m. in Tuesday at June.', 'Our exam is in 10 a.m. at Tuesday on June.', 'Our exam is at 10 a.m. in Tuesday on June.'],
        answer: 'Our exam is at 10 a.m. on Tuesday in June.',
        explanation: 'Arti: "Ujian kami pukul 10 pagi pada hari Selasa di bulan Juni."\n• Kenapa benar: Jam -> "at 10 a.m.", Hari -> "on Tuesday", Bulan -> "in June".\n• Kenapa salah: Opsi lain menukar pasangan segitiga waktu IN–ON–AT.'
      }
    ], `${todayKey}:grammar:dasar:4`),
    source: 'fallback'
  };
}

const DASAR_BUILDERS = [
  makeDasarSimplePresent,
  makeDasarSimplePast,
  makeDasarPresentContinuous,
  makeDasarArticles,
  makeDasarPrepositions
];

export function getDasarFallbackLesson(todayKey, topicHint = '') {
  const cleanHint = String(topicHint || '').toLowerCase();
  if (cleanHint.includes('past')) return makeDasarSimplePast(todayKey);
  if (cleanHint.includes('continuous')) return makeDasarPresentContinuous(todayKey);
  if (cleanHint.includes('article')) return makeDasarArticles(todayKey);
  if (cleanHint.includes('preposition')) return makeDasarPrepositions(todayKey);

  const parts = String(todayKey || '').split('-').map(Number);
  const daySeed = (parts[0] || 0) * 372 + (parts[1] || 0) * 31 + (parts[2] || 1);
  const idx = Math.abs(daySeed) % DASAR_BUILDERS.length;
  return DASAR_BUILDERS[idx](todayKey);
}
