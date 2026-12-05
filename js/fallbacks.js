/*
 * Saved answers for the tiles and quick buttons, used only when the AI helper cannot be reached.
 *
 * Every text below is taken from APPROVED knowledge base entries (backend/knowledge/haske-kb.js, FAQ section)
 * and says the same thing. If an admin changes those entries, update the matching text here too.
 * Hausa and Fulfulde are developer drafts and must be checked by a native speaker.
 */
(function () {
  var NOTE = {
    en: ' His updated APM manifesto is still being ratified, so these proposals may change.',
    ha: ' Ana kan amincewa da sabon kundin manufofinsa na APM, don haka shawarwarin na iya canzawa.',
    ff: ' Defte miijooji APM ina jeyaa e jaɓeede, miijooji ɗi mbaawi waylude.',
  };
  function withNote(o) { return { en: o.en + NOTE.en, ha: o.ha + NOTE.ha, ff: o.ff + NOTE.ff }; }

  var who = {
    en: 'Abdulrahman Bashir Haske is an entrepreneur, philanthropist and politician from Adamawa State, and the APM governorship candidate for the 6 February 2027 election. His running mate is Engr. Safriel Judson Glah.',
    ha: 'Abdulrahman Bashir Haske ɗan kasuwa ne, mai taimakon al’umma kuma ɗan siyasa daga Jihar Adamawa. Shi ne ɗan takarar gwamna na APM a zaɓen 6 ga Fabrairu 2027, kuma mataimakiyar takararsa ita ce Engr. Safriel Judson Glah.',
    ff: 'Abdulrahman Bashir Haske ko jaagotooɗo, ballotooɗo yimɓe e politikiijo iwduɗo Adamawa. Kanko woni ɗaɓɓiitotooɗo Gomna APM e suɓngo 6 Feebariyee 2027. Ballo makko ko Engr. Safriel Judson Glah.',
  };

  window.FALLBACKS = {
    who: who,
    ticket: {
      en: who.en + ' Engr. Glah is a retired General Manager at NNPC Limited with more than 34 years in the oil and gas industry.',
      ha: who.ha + ' Engr. Glah ta yi ritaya a matsayin Babbar Manaja a NNPC Limited, kuma ta shafe sama da shekaru 34 a harkar mai da iskar gas.',
      ff: who.ff + ' Engr. Glah fuddii fooftagol e NNPC Limited, o golliima ko ɓuri duuɓi 34.',
    },
    movement: {
      en: 'The Haske Movement is the grassroots movement behind Haske’s 2027 campaign. Its stated vision is a more prosperous, inclusive and secure Adamawa, and its Haske Community platform invites citizens to discuss and shape policy.',
      ha: 'Haske Movement ƙungiya ce ta tushe da ke goyon bayan takarar Haske ta 2027. Burinta shi ne Adamawa mai wadata, mai haɗa kowa kuma mai tsaro, kuma tana gayyatar jama’a su tattauna manufofi.',
      ff: 'Haske Movement ko fedde yimɓe ɗakkiiɗe e ɗaɓɓitagol Haske 2027. Miijo mum ko Adamawa jom ngalu, renndinnde yimɓe fof, e jom kisal.',
    },
    manifesto: withNote({
      en: 'The published proposed agenda has seven pillars with headline targets: 300 billion naira of agro output; 1,200 km of feeder roads; all 226 ward health centres revitalised; 100,000 certified youth by 2030; open public contracts and salaries on the 24th; 75,000 cooperative micro-businesses funded; and a security response covering all 21 LGAs.',
      ha: 'Shirin da aka wallafa yana da ginshiƙai bakwai: amfanin gona na naira biliyan 300; titunan karkara kilomita 1,200; gyaran cibiyoyin lafiya 226; matasa 100,000 masu ƙwarewa nan da 2030; kwangiloli a fili da albashi ranar 24 ga wata; tallafi ga ƙananan kasuwanci 75,000; da tsaro a ƙananan hukumomi 21.',
      ff: 'Miijooji ɗi ngoni e ɗate njeeɗiɗi: ngesa naira miliyaar 300; laabi kilomeeter 1,200; safrirde 226; sukaaɓe 100,000 haa 2030; kontra’e e jaajeende e njoɓdi ñalnde 24; golle pamare 75,000; e kisal e leydi 21.',
    }),
    agriculture: withNote({
      en: 'The proposed agriculture pillar targets 300 billion naira of export-grade output, with processing and storage clusters in Demsa, Ganye and Mubi, fertilizer and seed subsidies, and guaranteed off-take prices with solar cold storage for over 150,000 smallholder farmers.',
      ha: 'Shirin noma yana burin samar da amfanin gona na naira biliyan 300, da cibiyoyin sarrafawa a Demsa, Ganye da Mubi, tallafin taki da iri, da tabbataccen farashin saye ga ƙananan manoma sama da 150,000.',
      ff: 'Miijo ngesa faandii ngesa naira miliyaar 300, e nokkuuji waylugol to Demsa, Ganye e Mubi, ballal bindi e aawdi, e coggu tabitingu ngam remooɓe ɓuri 150,000.',
    }),
    infrastructure: withNote({
      en: 'The proposed infrastructure pillar paves 1,200 kilometres of farm-to-market feeder roads, builds solar mini-grids, flood defences along the River Benue and clean municipal water, and the health pillar adds solar boreholes in every ward.',
      ha: 'Shirin ababen more rayuwa ya ƙunshi shimfiɗa titunan gona zuwa kasuwa na kilomita 1,200, ƙananan tashoshin wutar hasken rana, kariya daga ambaliya a gefen Kogin Benue, da ruwan sha mai tsafta, tare da rijiyoyin burtsatse a kowace mazaɓa.',
      ff: 'Miijo laabi: laabi ngesa haa luumo kilomeeter 1,200, yaynde naange, reentaade ndiyam mawngo e Maayo Benue, ndiyam laaɓuɗam, e ɓuuli e nokku fof.',
    }),
    health: withNote({
      en: 'The proposed health pillar revitalises all 226 ward primary healthcare centres with solar power and guaranteed medicines, gives fully subsidised antenatal care and safe delivery kits to mothers, and puts solar boreholes in every ward.',
      ha: 'Shirin lafiya ya ƙunshi gyaran cibiyoyin lafiya na matakin farko 226 da wutar hasken rana da tabbacin magunguna, kulawar awo kyauta ga mata masu juna biyu, da rijiyoyin burtsatse a kowace mazaɓa.',
      ff: 'Miijo cellal: wayleede safrirde 226 e yaynde naange e lekki, ƴeewndo reedu ko ɓolo ngam rewɓe, e ɓuuli naange e nokku fof.',
    }),
    youth: withNote({
      en: 'The proposed youth pillar includes Innovation and Technology Hubs in Yola, Mubi and Numan, a 5 billion naira Youth Enterprise Seed Fund without collateral, re-equipped technical colleges in all 21 LGAs, and a target of 100,000 certified youth by 2030.',
      ha: 'Shirin matasa ya ƙunshi cibiyoyin fasaha a Yola, Mubi da Numan, asusun naira biliyan 5 na fara kasuwanci ba tare da jingina ba, gyaran kwalejojin fasaha a ƙananan hukumomi 21, da matasa 100,000 masu ƙwarewa nan da 2030.',
      ff: 'Miijo sukaaɓe: nokkuuji karallaagal to Yola, Mubi e Numan, kaalis naira miliyaar 5 ngam fuɗɗoo golle, duɗe karallaagal e leydi 21, e sukaaɓe 100,000 haa 2030.',
    }),
    education: withNote({
      en: 'The proposed agenda re-equips technical colleges in all 21 LGAs, builds Innovation and Technology Hubs in Yola, Mubi and Numan, and promises access to quality education. It does not yet publish targets for school buildings or teacher numbers.',
      ha: 'Shirin ya ƙunshi gyaran kwalejojin fasaha a ƙananan hukumomi 21, cibiyoyin fasaha a Yola, Mubi da Numan, da samar da ingantaccen ilimi. Bai riga ya wallafa adadin makarantu ko malamai ba.',
      ff: 'Miijooji ɗi ngoni wayleede duɗe karallaagal e leydi 21, nokkuuji karallaagal to Yola, Mubi e Numan, e jaŋde moƴƴere. Limre duɗe walla jannginooɓe holliraaka tukuna.',
    }),
    women: withNote({
      en: 'The proposals include zero-interest credit for 75,000 market women and artisan cooperatives and a maternal and infant care programme with free antenatal care and delivery kits. His running mate, Engr. Safriel Judson Glah, is a woman.',
      ha: 'Shawarwarin sun haɗa da bashi marar ruwa ga matan kasuwa da ƙungiyoyin masu sana’a 75,000, da kulawar mata masu juna biyu da jarirai kyauta. Mataimakiyar takararsa, Engr. Safriel Judson Glah, mace ce.',
      ff: 'Miijooji ɗi ngoni ñamaande alaa ɓeydaari ngam rewɓe luumo 75,000, e ballal rewɓe reedu’en e ɓikkoy. Ballo makko, Engr. Safriel Judson Glah, ko debbo.',
    }),
    security: withNote({
      en: 'The proposed security pillar creates an Adamawa Security Trust Fund to support security agencies, peace councils of traditional and religious leaders, and trained, vetted community vigilante units, with an integrated security response across all 21 LGAs.',
      ha: 'Shirin tsaro ya ƙunshi Asusun Tallafin Tsaro na Adamawa, majalisun zaman lafiya na sarakuna da malaman addini, da ’yan sa kai da aka horar kuma aka tantance, a dukkan ƙananan hukumomi 21.',
      ff: 'Miijo kisal: Kaalis Kisal Adamawa, batuuji jam laamiiɓe aada e hooreeɓe diine, e fedde reentooɓe wuro ekkitinaaɓe, e leydi 21 fof.',
    }),
    governance: withNote({
      en: 'The proposed governance pillar promises salaries paid on the 24th of every month, indexed promotions, digitised pensions, fully open public contracting with a digital procurement portal, and an independent state auditor.',
      ha: 'Shirin shugabanci ya yi alƙawarin biyan albashi ranar 24 ga kowane wata, ƙarin girma bisa tsari, biyan fansho ta hanyar zamani, kwangiloli a fili ta intanet, da mai binciken kuɗi mai zaman kansa.',
      ff: 'Miijo laamu: njoɓdi ñalnde 24 lewru fof, ɓeydugol daraja e laawol, fansho e dijital, kontra’e e jaajeende, e ƴeewtoowo kaalis laamu.',
    }),
    join: {
      en: 'You can join voluntarily at abdulrahmanbashirhaske.com/register or abh2027.com, volunteer through grassroots@haske.community, visit the secretariat on Lamido Zubairu Way in Jimeta-Yola, or follow @officialabhaske.',
      ha: 'Za ka iya shiga da son ranka ta abdulrahmanbashirhaske.com/register ko abh2027.com, ka yi aikin sa kai ta grassroots@haske.community, ko ka ziyarci ofishin a Lamido Zubairu Way, Jimeta-Yola, ko ka bi @officialabhaske.',
      ff: 'Aɗa waawi naatude e welo maa e abdulrahmanbashirhaske.com/register walla abh2027.com, walla winndu e grassroots@haske.community, walla jokku @officialabhaske.',
    },
    // Any other topic. {topic} is replaced with the tile label.
    _generic: {
      en: "I can't reach the AI helper right now, so I can't answer about {topic} in detail. Please try again in a few minutes, or visit abdulrahmanbashirhaske.com for the official agenda.",
      ha: "Ba zan iya samun mataimakin AI a yanzu ba, don haka ba zan iya amsa game da {topic} dalla-dalla ba. Don Allah ka sake gwadawa nan da 'yan mintuna, ko ka ziyarci abdulrahmanbashirhaske.com.",
      ff: 'Mi heɓataa ballo AI jooni, mi waawataa jaabaade fii {topic} no feewi. Tiiɗno eto kadi ɓaawo hojomaaje seeɗa, walla yillo abdulrahmanbashirhaske.com.',
    },
  };
})();
