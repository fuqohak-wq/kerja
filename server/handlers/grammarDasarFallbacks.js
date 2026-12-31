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
        type: 'fill_blank',
        question: 'My colleague _____ to campus by motorcycle every morning.',
        options: ['goes', 'go', 'going', 'is go'],
        answer: 'goes',
        explanation: 'Arti: "Rekan saya pergi ke kampus naik motor setiap pagi."\n• Kenapa benar: "My colleague" subjek tunggal (= he/she) dan ada keterangan rutin "every morning", jadi "go" ditambah -es menjadi "goes".\n• Kenapa salah: "go" untuk subjek jamak/I/you/we/they; "going" butuh to be; "is go" tidak baku.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "always" in: "He always arrives on time."',
        options: ['Every time', 'Rarely', 'Never', 'Once'],
        answer: 'Every time',
        explanation: 'Arti: "Dia selalu tiba tepat waktu."\n• Kenapa benar: "always" berarti selalu / setiap saat, sinonim terdekatnya adalah "Every time".\n• Kenapa salah: "Rarely" berarti jarang; "Never" berarti tidak pernah (antonimnya!); "Once" berarti satu kali.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "She does not drink coffee at night."',
        options: [
          'Dia tidak minum kopi pada malam hari.',
          'Dia sedang tidak minum kopi malam ini.',
          'Dia tidak minum kopi tadi malam.',
          'Dia belum minum kopi malam ini.'
        ],
        answer: 'Dia tidak minum kopi pada malam hari.',
        explanation: 'Arti: "She does not drink coffee at night." = kebiasaan negatif Simple Present.\n• Kenapa benar: "does not drink" + "at night" menyatakan kebiasaan rutin yang tidak dilakukan pada malam hari.\n• Kenapa salah: "sedang tidak" = Present Continuous; "tadi malam" = Simple Past; "belum" = Present Perfect.'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best describes the word "routine"?',
        options: [
          'A regular way of doing things that you repeat often',
          'A sudden surprise that happens only once in life',
          'A difficult exam taken at the end of a semester',
          'A long journey across different countries'
        ],
        answer: 'A regular way of doing things that you repeat often',
        explanation: 'Arti: "routine" = rutinitas / kebiasaan teratur.\n• Kenapa benar: "A regular way of doing things that you repeat often" (cara teratur melakukan sesuatu yang sering diulang) adalah arti tepat dari "routine".\n• Kenapa salah: Kejutan sekali seumur hidup (surprise), ujian akhir (exam), dan perjalanan jauh (journey) bukan makna "routine".'
      },
      {
        type: 'fill_blank',
        question: 'Students _____ usually study in the library on Sundays.',
        options: ["don't", "doesn't", "isn't", 'not'],
        answer: "don't",
        explanation: 'Arti: "Para mahasiswa biasanya tidak belajar di perpustakaan pada hari Minggu."\n• Kenapa benar: Subjek jamak "Students" (= they) memakai kata bantu negatif "don\'t" + V1 ("study").\n• Kenapa salah: "doesn\'t" hanya untuk he/she/it; "isn\'t" tidak langsung diikuti V1; "not" tidak boleh berdiri sendiri.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Apakah Budi berlatih bahasa Inggris di rumah?"',
        options: [
          'Does Budi practice English at home?',
          'Does Budi practices English at home?',
          'Do Budi practice English at home?',
          'Is Budi practice English at home?'
        ],
        answer: 'Does Budi practice English at home?',
        explanation: 'Arti: Pertanyaan kebiasaan dengan subjek tunggal "Budi".\n• Kenapa benar: Pola tanya Simple Present tunggal = Does + S + V1 dasar ("practice").\n• Kenapa salah: "Does Budi practices" dobel -s; "Do" hanya untuk jamak/I/you/we/they; "Is" tidak dipakai bersama V1 "practice".'
      },
      {
        type: 'error_check',
        question: 'Choose the ONLY grammatically correct sentence:',
        options: [
          "She doesn't eat spicy food.",
          "She don't eat spicy food.",
          "She doesn't eats spicy food.",
          'She not eats spicy food.'
        ],
        answer: "She doesn't eat spicy food.",
        explanation: 'Arti: "Dia tidak makan makanan pedas."\n• Kenapa benar: Pola negatif subjek tunggal: She + doesn\'t + V1 ("eat").\n• Kenapa salah: "don\'t" bukan pasangan "she"; "doesn\'t eats" dobel -s; "not eats" kehilangan kata bantu "does".'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the ANTONYM (opposite) of "early" in: "The library opens early."',
        options: ['Late', 'Quickly', 'Quietly', 'Open'],
        answer: 'Late',
        explanation: 'Arti: "Perpustakaan buka lebih awal."\n• Kenapa benar: "early" (awal/pagi-pagi) berlawanan arti dengan "Late" (terlambat/larut).\n• Kenapa salah: "Quickly" berarti cepat; "Quietly" berarti tenang; "Open" berarti terbuka (bukan lawan "early").'
      },
      {
        type: 'fill_blank',
        question: 'Water _____ at 100 degrees Celsius.',
        options: ['boils', 'boil', 'boiling', 'is boil'],
        answer: 'boils',
        explanation: 'Arti: "Air mendidih pada suhu 100 derajat Celsius."\n• Kenapa benar: Fakta ilmiah memakai Simple Present. Subjek "water" tak terhitung (tunggal) -> "boils".\n• Kenapa salah: "boil" tanpa -s salah untuk tunggal; "boiling" butuh to be; "is boil" tidak baku.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "Our department holds a seminar every semester."',
        options: [
          'Jurusan kami mengadakan seminar setiap semester.',
          'Jurusan kami baru saja mengadakan seminar semester ini.',
          'Jurusan kami akan mengadakan seminar semester depan.',
          'Jurusan kami pernah mengadakan seminar tahun lalu.'
        ],
        answer: 'Jurusan kami mengadakan seminar setiap semester.',
        explanation: 'Arti: "holds ... every semester" = kebiasaan/jadwal berulang.\n• Kenapa benar: Kata "holds" (Simple Present) + "every semester" berarti rutin diadakan setiap semester.\n• Kenapa salah: Opsi lain menggeser waktu ke baru saja, masa depan, atau masa lalu.'
      },
      {
        type: 'definition_en',
        question: 'Choose the word that matches this English definition: "A person who works with you at the same campus or office."',
        options: ['Colleague', 'Neighbor', 'Customer', 'Passenger'],
        answer: 'Colleague',
        explanation: 'Arti: "Colleague" = rekan kerja.\n• Kenapa benar: Orang yang bekerja di tempat/kampus yang sama disebut "colleague".\n• Kenapa salah: "Neighbor" = tetangga rumah; "Customer" = pelanggan; "Passenger" = penumpang kendaraan.'
      },
      {
        type: 'fill_blank',
        question: 'The morning class starts _____ 7:30, so we leave home at 7:00.',
        options: ['at', 'on', 'in', 'to'],
        answer: 'at',
        explanation: 'Arti: "Kelas pagi mulai pukul 7:30, jadi kami berangkat dari rumah pukul 7:00."\n• Kenapa benar: Kata acak dalam kalimat ini menguji preposisi jam: jam tepat selalu memakai "at".\n• Kenapa salah: "on" untuk hari/tanggal; "in" untuk bulan/tahun; "to" berarti arah.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Orang tua saya tinggal di Surabaya."',
        options: [
          'My parents live in Surabaya.',
          'My parents lives in Surabaya.',
          'My parent live in Surabaya.',
          'My parents are live in Surabaya.'
        ],
        answer: 'My parents live in Surabaya.',
        explanation: 'Arti: "My parents" = ayah dan ibu (jamak).\n• Kenapa benar: Subjek jamak memakai kata kerja dasar tanpa -s ("live") + kota memakai "in".\n• Kenapa salah: "lives" khusus tunggal; "My parent" berarti satu orang saja; "are live" salah pola.'
      },
      {
        type: 'error_check',
        question: 'Choose the sentence with NO grammar mistake:',
        options: [
          'He washes his car every Sunday.',
          'He wash his car every Sunday.',
          'He washs his car every Sunday.',
          'He does washes his car every Sunday.'
        ],
        answer: 'He washes his car every Sunday.',
        explanation: 'Arti: "Dia mencuci mobilnya setiap hari Minggu."\n• Kenapa benar: Verb berakhiran -sh/-ch/-s/-x/-o ditambah -es untuk he/she/it -> "washes".\n• Kenapa salah: "wash" kurang -es; "washs" salah ejaan; "does washes" dobel -es.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "start" in: "What time does your class start?"',
        options: ['Begin', 'Finish', 'Cancel', 'Delay'],
        answer: 'Begin',
        explanation: 'Arti: "Jam berapa kelasmu mulai?"\n• Kenapa benar: "start" (mulai) bersinonim erat dengan "Begin".\n• Kenapa salah: "Finish" = selesai (antonim); "Cancel" = membatalkan; "Delay" = menunda.'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best matches the word "weekday"?',
        options: [
          'Any day from Monday to Friday',
          'Only Saturday and Sunday',
          'A national holiday celebrated every year',
          'The first day of a new month'
        ],
        answer: 'Any day from Monday to Friday',
        explanation: 'Arti: "weekday" = hari kerja (Senin–Jumat).\n• Kenapa benar: "Any day from Monday to Friday" mendefinisikan "weekday" dengan tepat.\n• Kenapa salah: Sabtu–Minggu adalah "weekend", bukan "weekday"; libur nasional disebut "public holiday".'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "I never drink iced tea when I am tired."',
        options: [
          'Saya tidak pernah minum es teh saat saya lelah.',
          'Saya sering minum es teh saat saya lelah.',
          'Saya jarang minum es teh saat saya senang.',
          'Saya tidak minum es teh kemarin saat lelah.'
        ],
        answer: 'Saya tidak pernah minum es teh saat saya lelah.',
        explanation: 'Arti: "never" = tidak pernah; "tired" = lelah.\n• Kenapa benar: Menerjemahkan secara tepat frekuensi ("never") dan kondisi ("tired").\n• Kenapa salah: "sering" (often), "jarang/senang" (rarely/happy), dan "kemarin" (yesterday) mengubah makna kalimat.'
      },
      {
        type: 'fill_blank',
        question: 'Children _____ playing outside because it is sunny and warm.',
        options: ['love', 'loves', 'loving', 'is love'],
        answer: 'love',
        explanation: 'Arti: "Anak-anak suka bermain di luar karena cuacanya cerah dan hangat."\n• Kenapa benar: "Children" adalah bentuk jamak tidak beraturan dari "child" (= they), sehingga pakai "love" tanpa -s.\n• Kenapa salah: "loves" khusus subjek tunggal; "loving" butuh to be; "is love" tidak baku.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Dia (perempuan) selalu memeriksa email di malam hari."',
        options: [
          'She always checks her email in the evening.',
          'She check always her email in the evening.',
          'She always check her email in the evening.',
          'She is always checks her email in the evening.'
        ],
        answer: 'She always checks her email in the evening.',
        explanation: 'Arti: Adverb frekuensi "always" ditaruh SEBELUM kata kerja utama.\n• Kenapa benar: Urutan tepat: She + always + checks (ada -s karena tunggal) + her email + in the evening.\n• Kenapa salah: "check always" salah urutan; "always check" kehilangan -s; "is always checks" dobel verb.'
      },
      {
        type: 'error_check',
        question: 'Spot the ONLY grammatically correct question:',
        options: [
          'Do they live near the university?',
          'Does they live near the university?',
          'Are they live near the university?',
          'Do they lives near the university?'
        ],
        answer: 'Do they live near the university?',
        explanation: 'Arti: "Apakah mereka tinggal di dekat universitas?"\n• Kenapa benar: Subjek jamak "they" + kata kerja utama V1 "live" memakai "Do".\n• Kenapa salah: "Does" khusus tunggal; "Are" tidak dipasangkan dengan V1 "live"; "lives" tidak boleh memakai -s setelah "Do".'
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
        type: 'fill_blank',
        question: 'My father _____ a new laptop two days ago.',
        options: ['bought', 'buy', 'buys', 'buyed'],
        answer: 'bought',
        explanation: 'Arti: "Ayah saya membeli laptop baru dua hari lalu."\n• Kenapa benar: "Two days ago" = Simple Past. "Buy" adalah irregular verb, sehingga V2-nya adalah "bought".\n• Kenapa salah: "buy/buys" untuk masa kini; "buyed" bukan bentuk yang sah.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the ANTONYM (opposite) of "remember" in: "He forgot his glasses yesterday."',
        options: ['Forget', 'Notice', 'Borrow', 'Repair'],
        answer: 'Forget',
        explanation: 'Arti: "Dia melupakan kacamatanya kemarin."\n• Kenapa benar: "remember" (mengingat) berlawanan langsung dengan "Forget" (melupakan; V2: forgot).\n• Kenapa salah: "Notice" = menyadari; "Borrow" = meminjam; "Repair" = memperbaiki.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "We watched a great documentary last night."',
        options: [
          'Kami menonton dokumenter yang bagus tadi malam.',
          'Kami sedang menonton dokumenter yang bagus malam ini.',
          'Kami selalu menonton dokumenter yang bagus setiap malam.',
          'Kami akan menonton dokumenter yang bagus besok malam.'
        ],
        answer: 'Kami menonton dokumenter yang bagus tadi malam.',
        explanation: 'Arti: "watched ... last night" = lampau selesai.\n• Kenapa benar: V2 "watched" + "last night" berarti kejadian sudah terjadi tadi malam.\n• Kenapa salah: Opsi lain salah waktu (sedang, selalu, atau akan).'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best explains the word "yesterday"?',
        options: [
          'The day right before today',
          'The day right after today',
          'Two weeks from now',
          'Every Sunday morning'
        ],
        answer: 'The day right before today',
        explanation: 'Arti: "yesterday" = kemarin.\n• Kenapa benar: "The day right before today" (hari tepat sebelum hari ini) adalah arti dari "yesterday".\n• Kenapa salah: "The day right after today" adalah "tomorrow" (besok).'
      },
      {
        type: 'fill_blank',
        question: 'Did you _____ your umbrella in the classroom?',
        options: ['leave', 'left', 'leaving', 'leaves'],
        answer: 'leave',
        explanation: 'Arti: "Apakah kamu meninggalkan payungmu di ruang kelas?"\n• Kenapa benar: Setelah "Did", kata kerja wajib kembali ke V1 dasar: "leave".\n• Kenapa salah: "left" adalah dobel lampau; "leaving" butuh to be; "leaves" untuk Simple Present.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Dia tidak datang ke kampus kemarin."',
        options: [
          'She did not come to campus yesterday.',
          'She did not came to campus yesterday.',
          'She does not come to campus yesterday.',
          'She was not come to campus yesterday.'
        ],
        answer: 'She did not come to campus yesterday.',
        explanation: 'Arti: Kalimat negatif lampau.\n• Kenapa benar: S + did not + V1 ("come") + yesterday.\n• Kenapa salah: "did not came" dobel lampau; "does not" masa kini; "was not come" tidak gramatikal.'
      },
      {
        type: 'error_check',
        question: 'Choose the ONLY grammatically correct sentence:',
        options: [
          "He didn't eat breakfast this morning.",
          "He didn't ate breakfast this morning.",
          "He doesn't ate breakfast this morning.",
          "He wasn't eat breakfast this morning."
        ],
        answer: "He didn't eat breakfast this morning.",
        explanation: 'Arti: "Dia tidak sarapan pagi tadi."\n• Kenapa benar: Negatif lampau memakai didn\'t + V1 ("eat").\n• Kenapa salah: "didn\'t ate" dobel lampau; "doesn\'t ate" campur tense; "wasn\'t eat" salah kata bantu.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "finished" in: "We finished our report last Friday."',
        options: ['Completed', 'Delayed', 'Cancelled', 'Avoided'],
        answer: 'Completed',
        explanation: 'Arti: "Kami menyelesaikan laporan kami Jumat lalu."\n• Kenapa benar: "finished" bersinonim erat dengan "Completed" (menuntaskan).\n• Kenapa salah: "Delayed" = menunda; "Cancelled" = membatalkan; "Avoided" = menghindari.'
      },
      {
        type: 'fill_blank',
        question: 'They were very happy _____ they won the first prize.',
        options: ['because', 'before', 'until', 'during'],
        answer: 'because',
        explanation: 'Arti: "Mereka sangat senang karena memenangkan juara pertama."\n• Kenapa benar: Kata sambung sebab-akibat yang menjelaskan alasan senang adalah "because".\n• Kenapa salah: "before" (sebelum), "until" (sampai), dan "during" (selama + kata benda) tidak cocok menghubungkan alasan.'
      },
      {
        type: 'definition_en',
        question: 'Choose the word matching this English definition: "To go to a place to see a person or spend time there."',
        options: ['Visit', 'Forget', 'Drop', 'Wait'],
        answer: 'Visit',
        explanation: 'Arti: "Visit" = mengunjungi.\n• Kenapa benar: Pergi ke suatu tempat untuk bertemu orang/menghabiskan waktu adalah definisi "visit".\n• Kenapa salah: "Forget" = lupa; "Drop" = menjatuhkan; "Wait" = menunggu.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "Where did you go last Sunday?"',
        options: [
          'Ke mana kamu pergi hari Minggu lalu?',
          'Di mana kamu tinggal sekarang?',
          'Kapan kamu pergi hari Minggu depan?',
          'Mengapa kamu pulang cepat tadi malam?'
        ],
        answer: 'Ke mana kamu pergi hari Minggu lalu?',
        explanation: 'Arti: "Where" = ke mana/di mana; "last Sunday" = Minggu lalu.\n• Kenapa benar: Menyampaikan tanya tujuan + waktu lampau secara tepat.\n• Kenapa salah: Opsi lain mengubah kata tanya ("Where" jadi "Kapan/Mengapa") atau waktunya.'
      },
      {
        type: 'fill_blank',
        question: 'Budi _____ me an email an hour ago.',
        options: ['sent', 'send', 'sends', 'sended'],
        answer: 'sent',
        explanation: 'Arti: "Budi mengirim saya sebuah email satu jam lalu."\n• Kenapa benar: "An hour ago" -> V2 irregular dari "send" adalah "sent".\n• Kenapa salah: "send/sends" present; "sended" bentuk salah.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Dia (laki-laki) minum dua gelas air setelah berlari."',
        options: [
          'He drank two glasses of water after running.',
          'He drinked two glasses of water after running.',
          'He did drank two glasses of water after running.',
          'He drunk two glasses of water after running.'
        ],
        answer: 'He drank two glasses of water after running.',
        explanation: 'Arti: drink (V1) – drank (V2) – drunk (V3).\n• Kenapa benar: Kalimat positif lampau memakai V2 "drank".\n• Kenapa salah: "drinked" tidak ada; "did drank" dobel lampau; "drunk" butuh have/has.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the ANTONYM (opposite) of "bought" in: "She bought an old book."',
        options: ['Sold', 'Found', 'Borrowed', 'Read'],
        answer: 'Sold',
        explanation: 'Arti: "Dia membeli sebuah buku lama."\n• Kenapa benar: Lawan kata "bought" (membeli) adalah "Sold" (menjual; V1: sell).\n• Kenapa salah: "Found" = menemukan; "Borrowed" = meminjam; "Read" = membaca.'
      },
      {
        type: 'error_check',
        question: 'Choose the sentence with NO grammar mistake:',
        options: [
          'They were tired after the long meeting.',
          'They was tired after the long meeting.',
          'They did tired after the long meeting.',
          'They are tired yesterday.'
        ],
        answer: 'They were tired after the long meeting.',
        explanation: 'Arti: "Mereka lelah setelah rapat yang panjang."\n• Kenapa benar: "Tired" kata sifat, subjek jamak "they" di masa lampau -> "were".\n• Kenapa salah: "was" khusus tunggal; "did" butuh kata kerja utama; "are ... yesterday" salah tense.'
      },
      {
        type: 'definition_en',
        question: 'Which English definition describes the word "deadline"?',
        options: [
          'The latest time or date when something must be finished',
          'A short break between two morning classes',
          'A list of words with their meanings',
          'A gift given on a birthday'
        ],
        answer: 'The latest time or date when something must be finished',
        explanation: 'Arti: "deadline" = tenggat waktu.\n• Kenapa benar: Batas waktu terakhir penyelesaian tugas disebut "deadline".\n• Kenapa salah: Waktu istirahat (break), daftar kata (glossary/dictionary), dan hadiah (present) bukan arti "deadline".'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "I put the keys on the table five minutes ago."',
        options: [
          'Saya meletakkan kunci itu di atas meja lima menit lalu.',
          'Saya sedang mencari kunci itu di meja sekarang.',
          'Saya selalu meletakkan kunci di laci setiap pagi.',
          'Saya lupa membawa kunci itu kemarin.'
        ],
        answer: 'Saya meletakkan kunci itu di atas meja lima menit lalu.',
        explanation: 'Arti: "put" (V1=V2=V3) + "five minutes ago" = lampau.\n• Kenapa benar: Menggambarkan tindakan meletakkan kunci yang sudah terjadi 5 menit lalu.\n• Kenapa salah: Opsi lain mengubah kata kerja menjadi mencari, selalu, atau lupa.'
      },
      {
        type: 'fill_blank',
        question: 'She _____ late to the first lecture this morning.',
        options: ['was', 'were', 'did', 'is'],
        answer: 'was',
        explanation: 'Arti: "Dia terlambat ke kuliah pertama pagi tadi."\n• Kenapa benar: "Late" kata sifat, subjek tunggal "she", waktu sudah berlalu -> "was".\n• Kenapa salah: "were" untuk jamak; "did" butuh verb utama; "is" untuk masa sekarang.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Kapan kamu tiba di Bandung?"',
        options: [
          'When did you arrive in Bandung?',
          'When do you arrived in Bandung?',
          'When were you arrive in Bandung?',
          'When did you arrived in Bandung?'
        ],
        answer: 'When did you arrive in Bandung?',
        explanation: 'Arti: Pertanyaan titik waktu lampau.\n• Kenapa benar: Pola tanya: When + did + S + V1 ("arrive") + in Bandung.\n• Kenapa salah: "do you arrived" campur tense; "were you arrive" salah to be; "did you arrived" dobel lampau.'
      },
      {
        type: 'error_check',
        question: 'Spot the ONLY grammatically correct sentence:',
        options: [
          'My sister studied English from 2018 to 2022.',
          'My sister studyed English from 2018 to 2022.',
          'My sister did studied English from 2018 to 2022.',
          'My sister studies English from 2018 to 2022.'
        ],
        answer: 'My sister studied English from 2018 to 2022.',
        explanation: 'Arti: "Saudara perempuan saya belajar bahasa Inggris dari 2018 sampai 2022."\n• Kenapa benar: Konsonan + y pada "study" berubah jadi -ied -> "studied".\n• Kenapa salah: "studyed" salah ejaan; "did studied" salah bentuk; "studies" untuk rutinitas sekarang.'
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
        type: 'fill_blank',
        question: 'Look! The baby _____ peacefully on the sofa.',
        options: ['is sleeping', 'sleeps', 'sleeping', 'are sleeping'],
        answer: 'is sleeping',
        explanation: 'Arti: "Lihat! Bayi itu sedang tidur nyenyak di sofa."\n• Kenapa benar: "Look!" menandakan sedang terjadi sekarang; "The baby" tunggal -> "is sleeping".\n• Kenapa salah: "sleeps" rutinitas; "sleeping" kurang to be; "are sleeping" untuk jamak.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "right now" in: "I am writing an email right now."',
        options: ['At this moment', 'Next week', 'Last night', 'Usually'],
        answer: 'At this moment',
        explanation: 'Arti: "Saya sedang menulis email saat ini."\n• Kenapa benar: "right now" berarti tepat detik ini, sinonim terdekatnya "At this moment".\n• Kenapa salah: "Next week" (minggu depan), "Last night" (tadi malam), "Usually" (biasanya) berbeda waktu.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "Be quiet! The students are taking their exam."',
        options: [
          'Harap tenang! Mahasiswa sedang mengerjakan ujian.',
          'Harap tenang! Mahasiswa sudah selesai ujian.',
          'Harap tenang! Mahasiswa akan ujian besok.',
          'Harap tenang! Mahasiswa tidak suka ujian.'
        ],
        answer: 'Harap tenang! Mahasiswa sedang mengerjakan ujian.',
        explanation: 'Arti: "are taking" = sedang berlangsung.\n• Kenapa benar: Tepat menggambarkan aktivitas yang sedang terjadi saat diucapkan.\n• Kenapa salah: Opsi lain menggeser menjadi selesai, besok, atau tidak suka.'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best matches the word "temporary"?',
        options: [
          'Lasting only for a short time, not permanent',
          'Never changing forever',
          'Very expensive to buy',
          'Difficult to understand'
        ],
        answer: 'Lasting only for a short time, not permanent',
        explanation: 'Arti: "temporary" = sementara.\n• Kenapa benar: Present Continuous sering dipakai untuk situasi sementara ("staying at a hotel this week").\n• Kenapa salah: "Never changing" = permanen (antonimnya!); mahal dan sulit dipahami bukan arti "temporary".'
      },
      {
        type: 'fill_blank',
        question: 'Listen! Someone _____ at the front door.',
        options: ['is knocking', 'knocks', 'knocking', 'are knocking'],
        answer: 'is knocking',
        explanation: 'Arti: "Dengar! Seseorang sedang mengetuk pintu depan."\n• Kenapa benar: "Someone" selalu dianggap subjek tunggal + "Listen!" -> "is knocking".\n• Kenapa salah: "knocks" rutinitas; "knocking" tanpa to be; "are knocking" salah karena "someone" tunggal.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Di luar sedang hujan sekarang."',
        options: [
          'It is raining outside right now.',
          'It rains outside right now.',
          'It raining outside right now.',
          'It is rain outside right now.'
        ],
        answer: 'It is raining outside right now.',
        explanation: 'Arti: Cuaca yang sedang berlangsung sekarang.\n• Kenapa benar: Subject "It" + to be "is" + V-ing "raining".\n• Kenapa salah: "rains" rutinitas; "raining" kurang "is"; "is rain" tidak memakai -ing.'
      },
      {
        type: 'error_check',
        question: 'Choose the ONLY grammatically correct sentence:',
        options: [
          'They are making a cake right now.',
          'They making a cake right now.',
          'They are makeing a cake right now.',
          'They is making a cake right now.'
        ],
        answer: 'They are making a cake right now.',
        explanation: 'Arti: "Mereka sedang membuat kue sekarang."\n• Kenapa benar: Huruf -e sunyi pada "make" dihapus sebelum -ing -> "making", pasangan "They are".\n• Kenapa salah: Opsi lain kehilangan "are", salah ejaan "makeing", atau salah to be "is".'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the ANTONYM (opposite) of "noisy" in: "The class is quiet now."',
        options: ['Quiet', 'Crowded', 'Bright', 'Modern'],
        answer: 'Quiet',
        explanation: 'Arti: "Kelasnya tenang sekarang."\n• Kenapa benar: "noisy" (ramai/berisik) berlawanan dengan "Quiet" (tenang/hening).\n• Kenapa salah: "Crowded" (padat), "Bright" (terang), dan "Modern" bukan lawan kata "noisy".'
      },
      {
        type: 'fill_blank',
        question: 'I _____ the answer to that question right now.',
        options: ['know', 'am knowing', 'knowing', 'is knowing'],
        answer: 'know',
        explanation: 'Arti: "Saya tahu jawaban pertanyaan itu sekarang."\n• Kenapa benar: "Know" adalah stative verb (keadaan pikiran), sehingga TIDAK memakai bentuk -ing.\n• Kenapa salah: "am knowing" tidak alami dalam bahasa Inggris baku.'
      },
      {
        type: 'definition_en',
        question: 'Choose the word matching this English definition: "To make a picture or plan clear so other people can understand it."',
        options: ['Explain', 'Sleep', 'Drop', 'Whisper'],
        answer: 'Explain',
        explanation: 'Arti: "Explain" = menjelaskan.\n• Kenapa benar: Membantu orang lain memahami sesuatu secara jelas disebut "explain".\n• Kenapa salah: "Sleep" = tidur; "Drop" = menjatuhkan; "Whisper" = berbisik.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "My friend is staying in a hotel this week."',
        options: [
          'Teman saya sedang menginap di hotel minggu ini.',
          'Teman saya tinggal permanen di hotel itu.',
          'Teman saya menginap di hotel bulan lalu.',
          'Teman saya bekerja sebagai manajer hotel.'
        ],
        answer: 'Teman saya sedang menginap di hotel minggu ini.',
        explanation: 'Arti: Situasi sementara ("this week").\n• Kenapa benar: "is staying ... this week" menyatakan tempat menginap sementara minggu ini.\n• Kenapa salah: Permanen memakai "lives/stays", bulan lalu = lampau.'
      },
      {
        type: 'fill_blank',
        question: 'She is wearing a warm _____ because it is cold outside.',
        options: ['jacket', 'umbrella', 'dictionary', 'spoon'],
        answer: 'jacket',
        explanation: 'Arti: "Dia sedang mengenakan jaket hangat karena di luar dingin."\n• Kenapa benar: Kata acak dalam kalimat ini menguji kosakata logis: benda hangat yang dipakai ("wearing") saat dingin adalah "jacket".\n• Kenapa salah: "umbrella" (payung) bukan pakaian hangat; "dictionary" (kamus) dan "spoon" (sendok) tidak masuk akal dipakai.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Mengapa kamu tertawa begitu keras?"',
        options: [
          'Why are you laughing so loudly?',
          'Why do you laughing so loudly?',
          'Why is you laughing so loudly?',
          'Why are you laugh so loudly?'
        ],
        answer: 'Why are you laughing so loudly?',
        explanation: 'Arti: Pertanyaan aktivitas yang sedang berlangsung.\n• Kenapa benar: Why + are + you + V-ing ("laughing").\n• Kenapa salah: "do you laughing" salah kata bantu; "is you" salah to be; "are you laugh" kurang -ing.'
      },
      {
        type: 'error_check',
        question: 'Choose the correct spelling of the V-ing form of "run":',
        options: ['running', 'runing', 'runnging', 'runn'],
        answer: 'running',
        explanation: 'Arti: "running" = sedang berlari.\n• Kenapa benar: Pola CVC satu suku kata (r-u-n) menggandakan konsonan akhir sebelum -ing -> "running".\n• Kenapa salah: "runing" kurang satu "n"; lainnya salah ejaan.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "peacefully" in: "The baby is sleeping peacefully."',
        options: ['Calmly', 'Loudly', 'Angrily', 'Quickly'],
        answer: 'Calmly',
        explanation: 'Arti: "Bayi itu sedang tidur dengan tenang."\n• Kenapa benar: "peacefully" bersinonim dengan "Calmly" (dengan tenang/damai).\n• Kenapa salah: "Loudly" = keras (berlawanan!); "Angrily" = marah; "Quickly" = cepat.'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best explains "discussion"?',
        options: [
          'A conversation where people share ideas about a topic',
          'A quiet place where you keep books',
          'A long sleep during the afternoon',
          'A mistake made in spelling'
        ],
        answer: 'A conversation where people share ideas about a topic',
        explanation: 'Arti: "discussion" = diskusi.\n• Kenapa benar: Percakapan berbagi ide tentang suatu topik disebut "discussion".\n• Kenapa salah: Tempat buku = library; tidur siang = nap; salah eja = typo.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "I want to drink warm tea this afternoon."',
        options: [
          'Saya ingin minum teh hangat sore ini.',
          'Saya sedang membuat teh dingin pagi ini.',
          'Saya sudah minum teh hangat kemarin.',
          'Saya tidak suka teh hangat setiap sore.'
        ],
        answer: 'Saya ingin minum teh hangat sore ini.',
        explanation: 'Arti: "want" (stative verb) = ingin; "warm tea" = teh hangat.\n• Kenapa benar: Menyampaikan keinginan minum teh hangat sore ini.\n• Kenapa salah: Opsi lain mengubah kata kerja, suhu teh, atau waktunya.'
      },
      {
        type: 'fill_blank',
        question: 'Are the laptops _____ properly right now?',
        options: ['working', 'work', 'worked', 'works'],
        answer: 'working',
        explanation: 'Arti: "Apakah laptop-laptop itu berfungsi dengan baik sekarang?"\n• Kenapa benar: Setelah "Are" dalam kalimat tanya aktif continuous wajib diikuti V-ing "working".\n• Kenapa salah: "work/works/worked" tidak cocok langsung setelah "Are".'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Apakah kamu sedang menunggu bus?"',
        options: [
          'Are you waiting for the bus?',
          'Do you waiting for the bus?',
          'Is you waiting for the bus?',
          'Are you wait for the bus?'
        ],
        answer: 'Are you waiting for the bus?',
        explanation: 'Arti: Tanya sedang menunggu.\n• Kenapa benar: Are + you + waiting + for the bus.\n• Kenapa salah: "Do" tidak berpasangan dengan V-ing; "Is" bukan pasangan "you"; "wait" kurang -ing.'
      },
      {
        type: 'error_check',
        question: 'Spot the ONLY grammatically correct sentence:',
        options: [
          'He is sitting near the window right now.',
          'He is siting near the window right now.',
          'He sitting near the window right now.',
          'He are sitting near the window right now.'
        ],
        answer: 'He is sitting near the window right now.',
        explanation: 'Arti: "Dia sedang duduk di dekat jendela sekarang."\n• Kenapa benar: "sit" -> "sitting" (ganda t), dengan "He is".\n• Kenapa salah: "siting" salah ejaan/arti; opsi ketiga kurang "is"; "He are" salah to be.'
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
        type: 'fill_blank',
        question: 'I waited for _____ hour at the campus gate.',
        options: ['an', 'a', 'the', 'many'],
        answer: 'an',
        explanation: 'Arti: "Saya menunggu selama satu jam di gerbang kampus."\n• Kenapa benar: Huruf "h" pada "hour" tidak dibaca (silent h), jadi bunyi awalnya vokal -> "an".\n• Kenapa salah: "a" khusus bunyi konsonan; "the" mengubah jadi jam tertentu; "many" butuh jamak "hours".'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "honest" in: "Budi is an honest lecturer."',
        options: ['Truthful', 'Greedy', 'Careless', 'Rude'],
        answer: 'Truthful',
        explanation: 'Arti: "Budi adalah dosen yang jujur."\n• Kenapa benar: "honest" (jujur) bersinonim dengan "Truthful".\n• Kenapa salah: "Greedy" (tamak), "Careless" (ceroboh), dan "Rude" (kasar) bernuansa negatif.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "Could you close the door, please?"',
        options: [
          'Tolong tutup pintunya ya?',
          'Tolong buka jendelanya ya?',
          'Apakah ada pintu di sana?',
          'Dia sudah menutup pintu itu kemarin.'
        ],
        answer: 'Tolong tutup pintunya ya?',
        explanation: 'Arti: "the door" = pintu tertentu yang sama-sama diketahui.\n• Kenapa benar: Permintaan sopan meminta menutup pintu tersebut.\n• Kenapa salah: Opsi lain mengubah kata kerja/objek/waktu.'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best explains "essential"?',
        options: [
          'Completely necessary and very important',
          'Hard to carry because it is heavy',
          'Only useful on rainy days',
          'Easy to forget immediately'
        ],
        answer: 'Completely necessary and very important',
        explanation: 'Arti: "essential" = sangat penting / mutlak diperlukan.\n• Kenapa benar: Sesuatu yang mutlak dibutuhkan disebut "essential".\n• Kenapa salah: Berat (heavy), berguna saat hujan, dan mudah lupa bukan makna "essential".'
      },
      {
        type: 'fill_blank',
        question: 'She teaches at _____ university in Yogyakarta.',
        options: ['a', 'an', 'the', 'some'],
        answer: 'a',
        explanation: 'Arti: "Dia mengajar di sebuah universitas di Yogyakarta."\n• Kenapa benar: "University" diawali bunyi konsonan /juː/ (seperti "y") -> pakai "a".\n• Kenapa salah: "an" khusus bunyi vokal; "some" tidak untuk benda tunggal.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Dia adalah mahasiswa terbaik di kelas kami."',
        options: [
          'He is the best student in our class.',
          'He is a best student in our class.',
          'He is best student in our class.',
          'He is an best student in our class.'
        ],
        answer: 'He is the best student in our class.',
        explanation: 'Arti: Superlatif "best" (terbaik).\n• Kenapa benar: Bentuk superlatif wajib memakai artikel "the" -> "the best student".\n• Kenapa salah: "a/an" atau tanpa artikel tidak gramatikal di depan superlatif.'
      },
      {
        type: 'error_check',
        question: 'Choose the ONLY grammatically correct sentence:',
        options: [
          'I bought an orange and a banana at the market.',
          'I bought a orange and an banana at the market.',
          'I bought orange and banana at market.',
          'I bought an orange and a banana at market.'
        ],
        answer: 'I bought an orange and a banana at the market.',
        explanation: 'Arti: "Saya membeli sebuah jeruk dan sebuah pisang di pasar."\n• Kenapa benar: "orange" vokal -> "an"; "banana" konsonan -> "a"; "at the market" baku.\n• Kenapa salah: Opsi lain menukar a/an atau menghapus artikel wajib.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the ANTONYM (opposite) of "useful" in: "We had a useful discussion."',
        options: ['Useless', 'Helpful', 'Valuable', 'Clear'],
        answer: 'Useless',
        explanation: 'Arti: "Kami melakukan diskusi yang bermanfaat."\n• Kenapa benar: "useful" (bermanfaat) berlawanan dengan "Useless" (sia-sia/tidak berguna).\n• Kenapa salah: "Helpful" & "Valuable" justru sinonimnya; "Clear" = jelas.'
      },
      {
        type: 'fill_blank',
        question: 'Take an umbrella; the sky looks dark and it might _____ soon.',
        options: ['rain', 'shine', 'freeze', 'laugh'],
        answer: 'rain',
        explanation: 'Arti: "Bawa payung; langit terlihat gelap dan mungkin akan segera hujan."\n• Kenapa benar: Kata acak kontekstual: petunjuk "umbrella" + "dark sky" mengarah ke "rain" (hujan).\n• Kenapa salah: "shine" (bersinar), "freeze" (membeku), dan "laugh" (tertawa) tidak nyambung dengan petunjuk payung.'
      },
      {
        type: 'definition_en',
        question: 'Choose the word matching this English definition: "Something that protects you from rain or strong sun."',
        options: ['Umbrella', 'Uniform', 'Notebook', 'Wallet'],
        answer: 'Umbrella',
        explanation: 'Arti: "Umbrella" = payung.\n• Kenapa benar: Pelindung dari hujan/panas matahari adalah "umbrella".\n• Kenapa salah: "Uniform" = seragam; "Notebook" = buku catatan; "Wallet" = dompet.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "Books are essential for lifelong learning."',
        options: [
          'Buku sangat penting untuk belajar sepanjang hayat.',
          'Buku itu mahal untuk dibeli oleh mahasiswa.',
          'Hanya buku sejarah yang berguna untuk belajar.',
          'Buku-buku itu sudah hilang di perpustakaan.'
        ],
        answer: 'Buku sangat penting untuk belajar sepanjang hayat.',
        explanation: 'Arti: Benda jamak umum ("Books" tanpa artikel) = buku secara umum.\n• Kenapa benar: Menerjemahkan "essential" (sangat penting) dan "lifelong learning" (belajar sepanjang hayat) secara akurat.\n• Kenapa salah: Opsi lain menambah makna yang tidak ada (mahal, sejarah, hilang).'
      },
      {
        type: 'fill_blank',
        question: 'I saw a cat in the garden. _____ cat looked very hungry.',
        options: ['The', 'A', 'An', '(tanpa artikel)'],
        answer: 'The',
        explanation: 'Arti: "Saya melihat seekor kucing di kebun. Kucing itu tampak sangat lapar."\n• Kenapa benar: Saat benda yang sudah diperkenalkan disebut ulang, gunakan "The".\n• Kenapa salah: "A" mengacu ke kucing lain yang berbeda.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Dia ingin menjadi seorang insinyur."',
        options: [
          'She wants to become an engineer.',
          'She wants to become engineer.',
          'She wants to become a engineer.',
          'She want to become an engineer.'
        ],
        answer: 'She wants to become an engineer.',
        explanation: 'Arti: Profesi tunggal wajib memakai a/an.\n• Kenapa benar: "She wants" + "an engineer" (bunyi vokal /e/).\n• Kenapa salah: Tanpa artikel tidak baku; "a engineer" salah bunyi; "She want" kurang -s.'
      },
      {
        type: 'error_check',
        question: 'Choose the sentence with NO grammar mistake:',
        options: [
          'She is wearing a uniform today.',
          'She is wearing an uniform today.',
          'She is wearing uniform today.',
          'She wearing a uniform today.'
        ],
        answer: 'She is wearing a uniform today.',
        explanation: 'Arti: "Dia sedang memakai seragam hari ini."\n• Kenapa benar: "Uniform" diawali bunyi konsonan /juː/ -> "a uniform".\n• Kenapa salah: "an uniform" terjebak huruf u; tanpa artikel salah; opsi terakhir kurang "is".'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "hungry" in: "The cat looked very hungry."',
        options: ['Starving', 'Sleepy', 'Thirsty', 'Full'],
        answer: 'Starving',
        explanation: 'Arti: "Kucing itu tampak sangat lapar."\n• Kenapa benar: "Starving" berarti sangat lapar (sinonim intens dari "hungry").\n• Kenapa salah: "Sleepy" = mengantuk; "Thirsty" = haus; "Full" = kenyang (antonimnya!).'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best describes "uniform"?',
        options: [
          'Special clothes worn by all members of a school or group',
          'A round fruit with sweet orange juice',
          'A small table beside a bed',
          'A musical instrument with six strings'
        ],
        answer: 'Special clothes worn by all members of a school or group',
        explanation: 'Arti: "uniform" = seragam.\n• Kenapa benar: Pakaian khusus yang dipakai serempak oleh anggota sekolah/instansi adalah "uniform".\n• Kenapa salah: Opsi lain mendeskripsikan jeruk, nakas, dan gitar.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "My friend plays the guitar every weekend."',
        options: [
          'Teman saya bermain gitar setiap akhir pekan.',
          'Teman saya membeli sebuah gitar baru kemarin.',
          'Teman saya sedang memperbaiki gitar sekarang.',
          'Teman saya tidak suka suara gitar.'
        ],
        answer: 'Teman saya bermain gitar setiap akhir pekan.',
        explanation: 'Arti: Idiom alat musik "play the guitar" + "every weekend".\n• Kenapa benar: Akurat menyampaikan kebiasaan bermain gitar setiap akhir pekan.\n• Kenapa salah: Opsi lain mengganti kata kerja atau waktunya.'
      },
      {
        type: 'fill_blank',
        question: '_____ sun rises early in the dry season.',
        options: ['The', 'A', 'An', 'Some'],
        answer: 'The',
        explanation: 'Arti: "Matahari terbit lebih awal pada musim kemarau."\n• Kenapa benar: Benda unik satu-satunya di bumi selalu memakai "The".\n• Kenapa salah: "A/An/Some" seolah ada banyak matahari.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Air penting bagi semua makhluk hidup."',
        options: [
          'Water is necessary for all living things.',
          'A water is necessary for all living things.',
          'An water is necessary for all living things.',
          'The waters are necessary for all living things.'
        ],
        answer: 'Water is necessary for all living things.',
        explanation: 'Arti: Benda tak terhitung secara umum tanpa artikel.\n• Kenapa benar: "Water" (tanpa artikel) + "is necessary for all living things".\n• Kenapa salah: "A/An water" salah untuk uncountable; "The waters" berbeda makna.'
      },
      {
        type: 'error_check',
        question: 'Spot the ONLY grammatically correct sentence:',
        options: [
          'They eat breakfast at 7 a.m. every day.',
          'They eat a breakfast at 7 a.m. every day.',
          'They eat the breakfast at 7 a.m. every day.',
          'They eats breakfast at 7 a.m. every day.'
        ],
        answer: 'They eat breakfast at 7 a.m. every day.',
        explanation: 'Arti: "Mereka sarapan pada jam 7 pagi setiap hari."\n• Kenapa benar: Nama waktu makan umum (breakfast/lunch/dinner) tanpa artikel, dan subjek "They" memakai "eat".\n• Kenapa salah: Menambah a/the sebelum breakfast umum kurang alami; "They eats" salah -s.'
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
        type: 'fill_blank',
        question: 'The meeting will begin _____ 9 o\'clock sharp.',
        options: ['at', 'on', 'in', 'to'],
        answer: 'at',
        explanation: 'Arti: "Rapat akan dimulai tepat pukul 9."\n• Kenapa benar: Jam spesifik selalu memakai "at".\n• Kenapa salah: "on" untuk hari/tanggal; "in" untuk bulan/tahun; "to" berarti arah.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "sharp" in: "The class starts at 8 a.m. sharp."',
        options: ['Exactly', 'Roughly', 'Later', 'Slowly'],
        answer: 'Exactly',
        explanation: 'Arti: "Kelas mulai tepat pukul 8 pagi."\n• Kenapa benar: Dalam konteks waktu, "sharp" berarti tepat sekali ("Exactly").\n• Kenapa salah: "Roughly" = kira-kira (lawan makna); "Later" = nanti; "Slowly" = pelan.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "We have a family dinner on Monday evening."',
        options: [
          'Kami makan malam keluarga pada Senin malam.',
          'Kami sarapan keluarga pada Senin pagi.',
          'Kami makan malam keluarga setiap bulan.',
          'Kami tidak jadi makan malam hari Senin.'
        ],
        answer: 'Kami makan malam keluarga pada Senin malam.',
        explanation: 'Arti: "on Monday evening" (hari selalu menang pakai "on").\n• Kenapa benar: Menyebut makan malam keluarga dan waktu "Senin malam" secara persis.\n• Kenapa salah: Opsi lain mengubah waktu makan atau harinya.'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best explains the word "venue"?',
        options: [
          'The place where an event, meeting, or conference happens',
          'The person who teaches at a university',
          'A book of maps of the world',
          'The time when a student wakes up'
        ],
        answer: 'The place where an event, meeting, or conference happens',
        explanation: 'Arti: "venue" = tempat/lokasi acara.\n• Kenapa benar: Gedung/tempat pelaksanaan acara disebut "venue".\n• Kenapa salah: Pengajar = lecturer; buku peta = atlas.'
      },
      {
        type: 'fill_blank',
        question: 'There is a calendar hanging _____ the wall.',
        options: ['on', 'in', 'at', 'under'],
        answer: 'on',
        explanation: 'Arti: "Ada kalender yang tergantung di dinding."\n• Kenapa benar: Dinding adalah permukaan tempat menempel -> "on the wall".\n• Kenapa salah: "in the wall" berarti tertanam di dalam tembok.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Ulang tahun saya pada tanggal 10 Desember."',
        options: [
          'My birthday is on December 10.',
          'My birthday is in December 10.',
          'My birthday is at December 10.',
          'My birthday is for December 10.'
        ],
        answer: 'My birthday is on December 10.',
        explanation: 'Arti: Tanggal lengkap (bulan + angka).\n• Kenapa benar: Tanggal lengkap wajib memakai "on".\n• Kenapa salah: "in" hanya untuk bulan saja ("in December"); "at" khusus jam.'
      },
      {
        type: 'error_check',
        question: 'Choose the ONLY grammatically correct sentence:',
        options: [
          'Our exam is at 10 a.m. on Tuesday in June.',
          'Our exam is on 10 a.m. in Tuesday at June.',
          'Our exam is in 10 a.m. at Tuesday on June.',
          'Our exam is at 10 a.m. in Tuesday on June.'
        ],
        answer: 'Our exam is at 10 a.m. on Tuesday in June.',
        explanation: 'Arti: "Ujian kami pukul 10 pagi pada hari Selasa di bulan Juni."\n• Kenapa benar: Jam -> "at", Hari -> "on", Bulan -> "in".\n• Kenapa salah: Opsi lain menukar aturan segitiga waktu IN–ON–AT.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the ANTONYM (opposite) of "inside" in: "I left my phone in my bag."',
        options: ['Outside', 'Beneath', 'Within', 'Around'],
        answer: 'Outside',
        explanation: 'Arti: "Saya meninggalkan ponsel di dalam tas."\n• Kenapa benar: "inside" / "in" (di dalam) berlawanan arti dengan "Outside" (di luar).\n• Kenapa salah: "Within" justru sinonimnya; "Beneath" = di bawah; "Around" = di sekitar.'
      },
      {
        type: 'fill_blank',
        question: 'Before leaving the office, she always turns off the _____ to save energy.',
        options: ['lights', 'ceiling', 'calendar', 'floor'],
        answer: 'lights',
        explanation: 'Arti: "Sebelum meninggalkan kantor, dia selalu mematikan lampu untuk menghemat energi."\n• Kenapa benar: Kata acak dalam kalimat ini menguji logika kosakata: "turns off" + "save energy" = "lights" (lampu).\n• Kenapa salah: Langit-langit, kalender, dan lantai tidak bisa dimatikan.'
      },
      {
        type: 'definition_en',
        question: 'Choose the word matching this English definition: "The place where passengers wait for a bus."',
        options: ['Bus stop', 'Classroom', 'Kitchen', 'Library'],
        answer: 'Bus stop',
        explanation: 'Arti: "Bus stop" = halte bus.\n• Kenapa benar: Titik tunggu penumpang bus adalah "bus stop" (menggunakan "at the bus stop").\n• Kenapa salah: Ruang kelas, dapur, dan perpustakaan bukan tempat menunggu bus.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "I prefer to read quietly at night."',
        options: [
          'Saya lebih suka membaca dengan tenang pada malam hari.',
          'Saya lebih suka tidur lebih cepat setiap siang.',
          'Saya jarang membaca buku pada akhir pekan.',
          'Saya sedang membaca buku keras-keras malam ini.'
        ],
        answer: 'Saya lebih suka membaca dengan tenang pada malam hari.',
        explanation: 'Arti: "prefer" = lebih suka; "at night" = malam hari.\n• Kenapa benar: Menerjemahkan pilihan, cara ("quietly"), dan waktu ("at night") secara tepat.\n• Kenapa salah: Opsi lain mengubah aktivitas dan keterangan waktunya.'
      },
      {
        type: 'fill_blank',
        question: 'Indonesia gained independence _____ 1945.',
        options: ['in', 'on', 'at', 'for'],
        answer: 'in',
        explanation: 'Arti: "Indonesia merdeka pada tahun 1945."\n• Kenapa benar: Tahun saja selalu memakai "in".\n• Kenapa salah: "on" hanya bila tanggal lengkap disebutkan; "at" untuk jam.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Apakah kamu sedang di rumah sekarang?"',
        options: [
          'Are you at home right now?',
          'Are you in home right now?',
          'Are you on home right now?',
          'Do you at home right now?'
        ],
        answer: 'Are you at home right now?',
        explanation: 'Arti: Lokasi rumah memakai ungkapan tetap.\n• Kenapa benar: Ungkapan baku adalah "at home" (tanpa "the") + "Are you".\n• Kenapa salah: "in home" dan "on home" tidak alami; "Do you at home" kehilangan kata kerja.'
      },
      {
        type: 'error_check',
        question: 'Choose the sentence with NO grammar mistake:',
        options: [
          'The conference takes place at Jakarta Convention Center.',
          'The conference takes place on Jakarta Convention Center.',
          'The conference take place at Jakarta Convention Center.',
          'The conference takes place to Jakarta Convention Center.'
        ],
        answer: 'The conference takes place at Jakarta Convention Center.',
        explanation: 'Arti: "Konferensi itu berlangsung di Jakarta Convention Center."\n• Kenapa benar: Gedung acara spesifik memakai "at", subjek tunggal memakai "takes".\n• Kenapa salah: "on/to" salah preposisi; "take" kurang -s.'
      },
      {
        type: 'synonym_antonym',
        question: 'Choose the closest SYNONYM of "wakes up" in: "He wakes up at 5:30 every morning."',
        options: ['Gets up', 'Goes to bed', 'Sits down', 'Turns off'],
        answer: 'Gets up',
        explanation: 'Arti: "Dia bangun pukul 5:30 setiap pagi."\n• Kenapa benar: Frasa sehari-hari yang sangat dekat maknanya dengan "wakes up" adalah "Gets up" (bangun tidur/beranjak dari kasur).\n• Kenapa salah: "Goes to bed" adalah antonimnya (tidur); "Sits down" = duduk; "Turns off" = mematikan.'
      },
      {
        type: 'definition_en',
        question: 'Which English definition best explains "semester"?',
        options: [
          'One half of a school or university year',
          'A single hour of morning class',
          'A weekend trip with family',
          'A small notebook used for shopping'
        ],
        answer: 'One half of a school or university year',
        explanation: 'Arti: "semester" = satu periode enam bulan (separuh tahun akademik).\n• Kenapa benar: Definisi tepat untuk semester di sekolah atau kampus.\n• Kenapa salah: Opsi lain membahas jam, liburan akhir pekan, dan buku catatan belanja.'
      },
      {
        type: 'en_to_id',
        question: 'Translate into accurate Bahasa Indonesia: "She wrote her name at the top of the page."',
        options: [
          'Dia menulis namanya di bagian paling atas halaman.',
          'Dia menghapus namanya dari sampul buku.',
          'Dia menulis alamatnya di belakang kartu.',
          'Dia menggambar peta di tengah papan tulis.'
        ],
        answer: 'Dia menulis namanya di bagian paling atas halaman.',
        explanation: 'Arti: "at the top of the page" = titik bagian atas halaman.\n• Kenapa benar: Akurat menerjemahkan kata kerja ("wrote") dan frasa lokasi ("at the top of the page").\n• Kenapa salah: Opsi lain mengubah objek dan letaknya.'
      },
      {
        type: 'fill_blank',
        question: 'My sister lives _____ Bandung with her husband.',
        options: ['in', 'on', 'at', 'from'],
        answer: 'in',
        explanation: 'Arti: "Saudara perempuan saya tinggal di Bandung bersama suaminya."\n• Kenapa benar: Nama kota selalu memakai "in".\n• Kenapa salah: "on" untuk permukaan/jalan; "at" untuk alamat titik spesifik.'
      },
      {
        type: 'id_to_en',
        question: 'Translate into the best English sentence: "Dia biasanya minum kopi pada pagi hari."',
        options: [
          'She usually drinks coffee in the morning.',
          'She usually drinks coffee on the morning.',
          'She usually drinks coffee at the morning.',
          'She usually drink coffee in the morning.'
        ],
        answer: 'She usually drinks coffee in the morning.',
        explanation: 'Arti: Bagian hari memakai "in the morning".\n• Kenapa benar: Subjek tunggal "She" -> "drinks", pagi hari -> "in the morning".\n• Kenapa salah: "on/at the morning" salah preposisi; "drink" kurang -s.'
      },
      {
        type: 'error_check',
        question: 'Spot the ONLY grammatically correct sentence:',
        options: [
          'The new semester starts on September 1st.',
          'The new semester starts in September 1st.',
          'The new semester starts at September 1st.',
          'The new semester start on September 1st.'
        ],
        answer: 'The new semester starts on September 1st.',
        explanation: 'Arti: "Semester baru dimulai pada 1 September."\n• Kenapa benar: Karena ada angka tanggal (1st), wajib memakai "on", dan subjek tunggal memakai "starts".\n• Kenapa salah: "in" hanya untuk bulan tanpa tanggal; "at" khusus jam; "start" kurang -s.'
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

export function getDasarFallbackLesson(todayKey, topicHint = '', excludeTopics = []) {
  const norm = (s) => String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const excluded = (Array.isArray(excludeTopics) ? excludeTopics : []).map(norm).filter(Boolean);
  const isBlocked = (title) => {
    const t = norm(title);
    return excluded.some((ex) => ex && (ex === t || (ex.length >= 8 && (t.includes(ex) || ex.includes(t)))));
  };

  const candidates = [
    { key: 'present continuous', altKey: 'continuous', build: makeDasarPresentContinuous, title: 'Present Continuous Tense' },
    { key: 'simple past', altKey: 'past', build: makeDasarSimplePast, title: 'Simple Past Tense' },
    { key: 'article', altKey: 'a, an, the', build: makeDasarArticles, title: 'Articles Dasar' },
    { key: 'preposition', altKey: 'in, on, at', build: makeDasarPrepositions, title: 'Prepositions of Time & Place' },
    { key: 'simple present', altKey: 'kebiasaan', build: makeDasarSimplePresent, title: 'Simple Present Tense' }
  ];

  const cleanHint = String(topicHint || '').toLowerCase();
  const hintMatch = candidates.find((c) => cleanHint.includes(c.key) || cleanHint.includes(c.altKey));
  if (hintMatch && !isBlocked(hintMatch.title)) {
    return hintMatch.build(todayKey);
  }

  // Strictly pick a topic NOT in excludeTopics!
  const unlearned = candidates.filter((c) => !isBlocked(c.title));
  if (unlearned.length > 0) {
    // Prefer moving forward (past -> continuous -> articles -> prepositions) before simple present
    const preferredOrder = ['simple past', 'present continuous', 'article', 'preposition', 'simple present'];
    for (const pk of preferredOrder) {
      const found = unlearned.find((c) => c.key === pk);
      if (found) return found.build(todayKey);
    }
    return unlearned[0].build(todayKey);
  }

  const parts = String(todayKey || '').split('-').map(Number);
  const daySeed = (parts[0] || 0) * 372 + (parts[1] || 0) * 31 + (parts[2] || 1);
  const idx = Math.abs(daySeed) % DASAR_BUILDERS.length;
  return DASAR_BUILDERS[idx](todayKey);
}
