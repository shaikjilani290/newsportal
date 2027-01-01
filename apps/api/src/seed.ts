import 'reflect-metadata';
import { loadDotenv } from './config/load-dotenv';
loadDotenv();
import { createDataSource } from './database/data-source';
import * as argon2 from 'argon2';
import sharp from 'sharp';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  CATEGORY_SEEDS, DISTRICT_SEEDS, PLAN_SEEDS,
} from '@news/shared';
import {
  Article, ArticleTag, Category, Comment, District, EpaperEdition, EpaperPage, HomepageBlock,
  Media, Menu, Plan, SpotNews, StaticPage, Tag, Tenant, TenantDomain, TenantSubscription, User,
} from './database/entities';
import { loadEnv } from './config/env';
import { findRepoRoot } from './common/utils/paths';

const env = loadEnv();
const root = findRepoRoot();
const uploads = path.isAbsolute(env.STORAGE_LOCAL_ROOT) ? env.STORAGE_LOCAL_ROOT : path.join(root, env.STORAGE_LOCAL_ROOT);

function paragraph(text: string): string {
  return '<p>' + text + '</p>';
}

function body(paragraphs: string[]): string {
  return paragraphs.map(paragraph).join('');
}

interface ArticleSeed {
  cat: string; photo: string; hoursAgo?: number;
  titleTe: string; titleEn: string;
  summaryTe: string; summaryEn: string;
  bodyTe: string; bodyEn: string;
  tags: string[]; district: string | null; breaking: boolean; views: number;
}

const ARTICLE_SEEDS: ArticleSeed[] = [
  {
    cat: 'politics', photo: 'politics-budget', titleTe: 'రాష్ట్ర బడ్జెట్‌లో విద్య, ఆరోగ్య రంగాలకు ప్రాధాన్యం', titleEn: 'State budget prioritises education and health',
    summaryTe: 'వచ్చే ఆర్థిక సంవత్సరం బడ్జెట్‌లో పాఠశాలల మౌలిక సదుపాయాలు, ప్రాథమిక ఆరోగ్య కేంద్రాలకు నిధులు పెరిగాయి.',
    summaryEn: 'The upcoming fiscal budget increases allocations for school infrastructure and primary health centres.',
    bodyTe: body([
      'రాష్ట్ర ప్రభుత్వం వచ్చే ఆర్థిక సంవత్సరానికి సంబంధించిన బడ్జెట్‌ను శాసనసభలో ప్రవేశపెట్టింది. విద్య, ఆరోగ్యం, మౌలిక సదుపాయాలకు ఈసారి అధిక ప్రాధాన్యం లభించింది.',
      'ప్రభుత్వ పాఠశాలల్లో డిజిటల్ తరగతి గదులు, మరుగుదొడ్లు, తాగునీటి సౌకర్యాల కోసం ప్రత్యేక నిధులు కేటాయించారు. ప్రాథమిక ఆరోగ్య కేంద్రాల్లో వైద్యులు, ఔషధాల అందుబాటును పెంచేందుకు కొత్త పథకం ప్రారంభమవుతుంది.',
      'వ్యవసాయ రంగానికి కూడా గత సంవత్సరం కంటే ఎక్కువ నిధులు కేటాయించినట్లు ఆర్థిక మంత్రి తెలిపారు. రైతులకు సాగునీరు, నిల్వ సౌకర్యాలు, మార్కెటింగ్ సహాయం అందించే కార్యక్రమాలు విస్తరిస్తాయి.',
      'బడ్జెట్‌పై ప్రతిపక్ష పార్టీలు చర్చ కోరాయి. నిధుల కేటాయింపు మంచిదని, కానీ అమలు వేగం పెరగాలని వారు అన్నారు. సంబంధిత శాఖలు ప్రతి నెలా పురోగతి నివేదిక సమర్పించాలని ప్రభుత్వం ఆదేశించింది.',
    ]),
    bodyEn: '<p>The state government presented its budget for the next fiscal year, with larger allocations for education, health and rural infrastructure. Opposition parties demanded a detailed debate and faster implementation.</p>',
    tags: ['బడ్జెట్', 'విద్య', 'ఆరోగ్యం'], district: 'Hyderabad', breaking: true, views: 18420,
  },
  {
    cat: 'cinema', photo: 'cinema-film', titleTe: 'స్వతంత్ర చిత్రం ప్రపంచ ఉత్సవంలో ప్రదర్శనకు ఎంపిక', titleEn: 'Independent film selected for world festival',
    summaryTe: 'తెలుగు గ్రామీణ జీవితాన్ని చిత్రించిన స్వతంత్ర సినిమా అంతర్జాతీయ ఉత్సవంలో ప్రదర్శితమవుతుంది.',
    summaryEn: 'A Telugu independent film about rural life will be screened at an international festival.',
    bodyTe: body([
      'తెలుగు గ్రామీణ జీవితాన్ని కథాంశంగా తీసుకున్న స్వతంత్ర చిత్రం అంతర్జాతీయ చలనచిత్ర ఉత్సవంలో ప్రదర్శనకు ఎంపికైంది. చిత్ర బృందం ఈ విషయాన్ని సోషల్ మీడియాలో ప్రకటించింది.',
      'చిన్న బడ్జెట్‌తో తీసిన ఈ చిత్రం స్థానిక కళాకారులతో పాటు కొత్త నటీనటులను పరిచయం చేస్తుంది. చిత్రీకరణ పూర్తిగా గ్రామాల్లో జరిగింది.',
      'దర్శకుడు మాట్లాడుతూ, మనుషుల జీవితాల్లోని చిన్న సంఘటనలే పెద్ద కథలుగా మారుతాయని చెప్పారు. ప్రేక్షకులకు స్థానిక నేపథ్యం, భాష దగ్గరగా అనిపిస్తుందని ఆశిస్తున్నట్లు తెలిపారు.',
      'ఉత్సవం తర్వాత చిత్రాన్ని ఎంపిక చేసిన నగరాల్లో ప్రదర్శించే ప్రణాళిక ఉంది. ఓటీటీ విడుదల తేదీని త్వరలో ప్రకటిస్తామని నిర్మాతలు తెలిపారు.',
    ]),
    bodyEn: '<p>An independent Telugu film set in rural India has been selected for an international film festival. The makers plan limited theatrical screenings before a streaming release.</p>',
    tags: ['సినిమా', 'ఉత్సవం'], district: null, breaking: false, views: 12640,
  },
  {
    cat: 'sports', photo: 'sports-cricket', titleTe: 'రాష్ట్ర క్రికెట్ జట్టు ఫైనల్‌కు చేరిక', titleEn: 'State cricket team reaches final',
    summaryTe: 'చివరి ఓవర్‌లో ప్రదర్శించిన పట్టుదలతో జట్టు రెండు వికెట్ల తేడాతో విజయం సాధించింది.',
    summaryEn: 'A determined finish helped the state side win by two wickets in the semi-final.',
    bodyTe: body([
      'జాతీయ టోర్నమెంట్ సెమీఫైనల్‌లో రాష్ట్ర క్రికెట్ జట్టు రెండు వికెట్ల తేడాతో విజయం సాధించి ఫైనల్‌కు చేరింది. లక్ష్యాన్ని ఛేదించే క్రమంలో మధ్య ఓవర్లలో వికెట్లు కోల్పోయినా చివరి వరకు పోరాడింది.',
      'ఆటగాళ్ల ప్రదర్శనపై కోచ్ సంతృప్తి వ్యక్తం చేశారు. బౌలింగ్ విభాగంలో క్రమశిక్షణ, ఫీల్డింగ్‌లో చురుకుదనం విజయానికి కారణమని ఆయన అన్నారు.',
      'ఫైనల్ మ్యాచ్ వచ్చే ఆదివారం జరుగుతుంది. టికెట్ల అమ్మకం ప్రారంభమైంది. ప్రసార హక్కులు కలిగిన ఛానెల్‌లో ప్రత్యక్ష ప్రసారం ఉంటుంది.',
    ]),
    bodyEn: '<p>The state cricket team reached the national tournament final with a two-wicket win. The final will be played on Sunday.</p>',
    tags: ['క్రికెట్', 'క్రీడలు'], district: 'Visakhapatnam', breaking: false, views: 9730,
  },
  {
    cat: 'business', photo: 'business-credit', titleTe: 'చిన్న పరిశ్రమలకు రుణ సహాయం కొత్త పథకం', titleEn: 'New credit scheme for small industries',
    summaryTe: 'ఉత్పత్తి, ఎగుమతులకు అవసరమైన పని మూలధనాన్ని సులభంగా పొందేలా బ్యాంకులు ప్రత్యేక విండో ఏర్పాటు చేశాయి.',
    summaryEn: 'Banks open a dedicated window to help small manufacturers access working capital.',
    bodyTe: body([
      'చిన్న, మధ్య తరహా పరిశ్రమలకు పని మూలధన రుణాలు అందించేందుకు బ్యాంకులు కొత్త విండోను ఏర్పాటు చేశాయి. దరఖాస్తు ప్రక్రియ పూర్తిగా ఆన్‌లైన్‌లో ఉంటుంది.',
      'రుణ మొత్తం, వడ్డీ రేటు, తిరిగి చెల్లింపు కాలం పరిశ్రమ పరిమాణాన్ని బట్టి నిర్ణయిస్తారు. చిన్న తయారీదారులకు మొదటి సంవత్సరం ప్రత్యేక రాయితీ ఉంటుంది.',
      'ఎగుమతి చేసే యూనిట్లకు అదనపు సహాయం లభిస్తుంది. డాక్యుమెంటేషన్ సరళీకరించినందున ఆమోదం వేగంగా జరుగుతుందని అధికారులు తెలిపారు.',
      'పరిశ్రమల సంఘాలు ఈ నిర్ణయాన్ని స్వాగతించాయి. అయితే దరఖాస్తు కేంద్రాలు జిల్లా స్థాయిలో పెరగాలని వారు కోరారు.',
    ]),
    bodyEn: '<p>Banks have launched a dedicated window for working capital loans to small and medium manufacturers. Industry bodies welcomed the move and asked for district-level support desks.</p>',
    tags: ['పరిశ్రమ', 'రుణాలు', 'ఆర్థికం'], district: 'Guntur', breaking: false, views: 6120,
  },
  {
    cat: 'technology', photo: 'technology-digital', titleTe: 'స్థానిక భాషల్లో డిజిటల్ సేవలు విస్తరణ', titleEn: 'Digital services expand in local languages',
    summaryTe: 'ప్రభుత్వ సేవలను తెలుగులో పొందేందుకు కొత్త మొబైల్ యాప్ అందుబాటులోకి వచ్చింది.',
    summaryEn: 'A new mobile app makes government services available in Telugu.',
    bodyTe: body([
      'ప్రభుత్వ సేవలను స్థానిక భాషలో పొందేందుకు రూపొందించిన మొబైల్ యాప్ అందుబాటులోకి వచ్చింది. ధ్రువపత్రాలు, సబ్సిడీ దరఖాస్తులు, ఫిర్యాదుల నమోదు ఇందులో చేయవచ్చు.',
      'యాప్‌లో ప్రతి సేవకు అవసరమైన పత్రాల జాబితా, దరఖాస్తు స్థితి స్పష్టంగా చూపిస్తారు. వృద్ధులు, మహిళలకు ప్రత్యేక సహాయ కేంద్రాలు ఏర్పాటు చేస్తున్నారు.',
      'డేటా భద్రతకు ప్రాధాన్యం ఇచ్చామని అధికారులు తెలిపారు. యాప్ ఉపయోగించే వారి సమాచారం ప్రభుత్వ సర్వర్లలో మాత్రమే నిల్వ ఉంటుంది.',
      'మొదటి దశలో పది సేవలు అందుబాటులో ఉండగా, వచ్చే నెలల్లో మరిన్ని సేవలు జోడిస్తామని ప్రకటించారు.',
    ]),
    bodyEn: '<p>A new mobile app offers selected government services in Telugu, including certificate applications and complaint registration. More services will be added in phases.</p>',
    tags: ['సాంకేతికం', 'యాప్'], district: 'Krishna', breaking: false, views: 7420,
  },
  {
    cat: 'lifestyle', photo: 'lifestyle-health', titleTe: 'ఇంటి ఆహారంలో చిన్న మార్పులతో ఆరోగ్యం', titleEn: 'Small changes at home for better health',
    summaryTe: 'రోజువారీ ఆహారంలో మొక్కల ఆధారిత పదార్థాలు, తగినంత నీరు చేర్చడం ఆరోగ్యానికి ఉపయోగం.',
    summaryEn: 'Adding plant-based foods and enough water to daily meals supports long-term health.',
    bodyTe: body([
      'రోజువారీ ఆహారంలో చిన్న మార్పులు చేసినా ఆరోగ్యంపై పెద్ద ప్రభావం పడుతుంది. చిరుధాన్యాలు, పప్పులు, కూరగాయలు, స్థానిక పండ్లను ఎక్కువగా చేర్చుకోవాలని పోషకాహార నిపుణులు సూచిస్తున్నారు.',
      'ఉదయం అల్పాహారాన్ని మానవద్దని, భోజనం సమయాన్ని క్రమంగా ఉంచుకోవాలని వారు చెబుతున్నారు. ప్రాసెస్ చేసిన ఆహారం, తీపి పానీయాల వినియోగం తగ్గించడం మంచిది.',
      'వ్యాయామం, నడక, తగినంత నిద్ర ఆరోగ్యానికి అవసరం. వ్యాధులు ఉన్నవారు ఆహార మార్పులు చేసే ముందు వైద్యుడిని సంప్రదించాలి.',
      'పిల్లల ఆహారంలో రంగురంగుల కూరగాయలు, పప్పు ధాన్యాలు చేర్చడం ద్వారా పోషకాలు అందుతాయి. ఇంట్లో వంట చేసుకోవడం వల్ల ఉప్పు, నూనె మోతాదును నియంత్రించవచ్చు.',
    ]),
    bodyEn: '<p>Small changes such as adding millets, pulses, vegetables and local fruit to daily meals can improve long-term health. Experts advise consulting a doctor before major diet changes.</p>',
    tags: ['ఆరోగ్యం', 'ఆహారం', 'జీవనశైలి'], district: null, breaking: false, views: 5210,
  },
  {
    cat: 'photo-gallery', photo: 'city-rain', titleTe: 'ఫొటోల్లో: వర్షంలో నగరం అందాలు', titleEn: 'In pictures: the city after rain',
    summaryTe: 'సాయంత్రం కురిసిన వర్షంతో నగర వీధులు, చెరువులు, ఉద్యానవనాలు ఎలా మారిపోయాయో చూడండి.',
    summaryEn: 'A photo essay on city streets, lakes and parks after an evening shower.',
    bodyTe: body([
      'సాయంత్రం కురిసిన వర్షం నగరానికి కొత్త రూపాన్ని ఇచ్చింది. రహదారులపై నీటి చారికలు, ఆకులపై చినుకులు, ఆకాశంలో మేఘాలు కలిసి అందమైన దృశ్యాలను సృష్టించాయి.',
      'ఉద్యానవనాల్లో సందర్శకుల రద్దీ పెరిగింది. చెరువు ఒడ్డున కూర్చుని సాయంత్రం గడిపే వారి సంఖ్య ఎక్కువగా ఉంది.',
      'రాత్రి వరకు అక్కడక్కడా తేలికపాటి వర్షం కురిసే అవకాశం ఉందని వాతావరణ శాఖ తెలిపింది. రహదారులపై జాగ్రత్తగా ప్రయాణించాలని పోలీసులు సూచించారు.',
    ]),
    bodyEn: '<p>An evening shower transformed city streets, lakes and parks. The weather office expects light rain in some areas until late night.</p>',
    tags: ['ఫొటోలు', 'వర్షం'], district: 'Hyderabad', breaking: false, views: 15320,
  },
  {
    cat: 'district', photo: 'farmers-market', titleTe: 'జిల్లాలో కొత్త రైతు బజార్ ప్రారంభం', titleEn: 'New farmers market opens in district',
    summaryTe: 'రైతులు నేరుగా వినియోగదారులకు కూరగాయలు అమ్ముకోవడానికి ఆధునిక మార్కెట్ ఏర్పాటు చేశారు.',
    summaryEn: 'A modern market allows farmers to sell vegetables directly to consumers.',
    bodyTe: body([
      'జిల్లా కేంద్రంలో కొత్త రైతు బజార్ ప్రారంభమైంది. రైతులు మధ్యవర్తులు లేకుండా నేరుగా వినియోగదారులకు కూరగాయలు, పండ్లు అమ్ముకోవచ్చు.',
      'మార్కెట్‌లో తూకం యంత్రాలు, చల్లని నిల్వ గదులు, తాగునీటి సౌకర్యం ఏర్పాటు చేశారు. ప్రతి రోజు ఉదయం ఆరు నుంచి మధ్యాహ్నం ఒంటి గంట వరకు విక్రయాలు జరుగుతాయి.',
      'స్థానిక రైతులు సంతోషం వ్యక్తం చేశారు. మంచి ధర లభిస్తుందని, వినియోగదారులకు తాజా కూరగాయలు అందుతాయని వారు అన్నారు.',
    ]),
    bodyEn: '<p>A new farmers market opened in the district headquarters, allowing growers to sell produce directly to consumers. Cold storage and drinking water facilities are available.</p>',
    tags: ['రైతులు', 'మార్కెట్'], district: 'Warangal', breaking: false, views: 4380,
  },
  {
    cat: 'editorial', photo: 'editorial-newspaper', titleTe: 'సంపాదకీయం: స్థానిక వార్తల శక్తి', titleEn: 'Editorial: the power of local news',
    summaryTe: 'ప్రజా సమస్యలను ప్రతిబింబించే స్థానిక పత్రికారంగం ప్రజాస్వామ్యానికి అవసరం.',
    summaryEn: 'Local journalism that reflects everyday concerns remains essential to democracy.',
    bodyTe: body([
      'స్థానిక వార్తలు ప్రజల రోజువారీ జీవితాన్ని ప్రతిబింబిస్తాయి. రహదారి మరమ్మతులు, నీటి సరఫరా, పాఠశాలల పరిస్థితి, ఆరోగ్య కేంద్రాల నిర్వహణ వంటి విషయాలు పెద్ద వార్తల కంటే ఎక్కువ ప్రభావం చూపుతాయి.',
      'పత్రికారంగం నిజాయితీగా, నిష్పక్షపాతంగా పనిచేయాలి. వార్తా సేకరణలో వాస్తవాలను ధ్రువీకరించడం, ప్రజల అభిప్రాయాలకు చోటు ఇవ్వడం, తప్పులను సవరించుకోవడం ముఖ్యం.',
      'డిజిటల్ యుగంలో వార్తలు వేగంగా వ్యాప్తి చెందుతాయి. అందుకే అప్రమత్తత, బాధ్యత మరింత పెరగాలి. స్థానిక సమాచారాన్ని నమ్మకమైన మూలాల నుంచి అందించడం మా బాధ్యత.',
      'ప్రజలు కూడా వార్తలను పంచుకునే ముందు ఆలోచించాలి. సమాజానికి ఉపయోగపడే చర్చ జరగాలంటే నిజమైన, సమతుల్యమైన సమాచారం అవసరం.',
    ]),
    bodyEn: '<p>Local reporting on roads, water, schools and health centres often affects daily life more than national headlines. Accuracy, accountability and corrections remain essential in the digital age.</p>',
    tags: ['సంపాదకీయం', 'పత్రికారంగం'], district: null, breaking: false, views: 3910,
  },
  {
    cat: 'district', photo: 'metro-expansion', hoursAgo: 1,
    titleTe: 'నగరం కదలికలో కొత్త అధ్యాయం: హైదరాబాద్ మెట్రో విస్తరణ',
    titleEn: 'A city on the move: Hyderabad expands Metro and feeder routes',
    summaryTe: 'మెట్రో మార్గాలు, ఫీడర్ బస్సులతో ఎక్కువ ఏరియాలు అనుసంధానమవుతాయని, ప్రయాణ సమయం తగ్గుతుందని అధికారులు తెలిపారు.',
    summaryEn: 'Hyderabad steps up its mobility push with a bigger Metro, better last-mile links, and a greener plan for growth.',
    bodyTe: body([
      'హైదరాబాద్ మెట్రో విస్తరణతో పాటు ఫీడర్ బస్సుల నెట్‌వర్క్‌ను పెంచే ప్రణాళికను అధికారులు వెల్లడించారు. ఇందుకోసం కొత్త కారిడార్లు, స్టేషన్ల వద్ద చివరి మైలు అనుసంధానం ఏర్పాటు చేయనున్నారు.',
      'ప్రయాణికుల సమయం తగ్గించడంతో పాటు పర్యావరణ అనుకూల రవాణాకు ప్రాధాన్యం ఇచ్చినట్లు అధికారులు తెలిపారు. మొదటి దశలో ప్రధాన స్టేషన్ల వద్ద ఎలక్ట్రిక్ బస్సులు అందుబాటులో ఉంటాయి.',
      'ప్రాజెక్టు పూర్తయ్యాక రోజువారీ ప్రయాణికుల సంఖ్య గణనీయంగా పెరుగుతుందని అంచనా వేస్తున్నారు. పనులు దశలవారీగా చేపట్టి ప్రతి దశను సమీక్షిస్తామని అధికారులు తెలిపారు.',
    ]),
    bodyEn: '<p>Hyderabad has unveiled an expanded Metro and feeder-bus plan aimed at connecting more neighbourhoods and cutting last-mile travel time across the city.</p>',
    tags: ['హైదరాబాద్', 'మెట్రో', 'రవాణా'], district: 'Hyderabad', breaking: false, views: 14260,
  },
  {
    cat: 'district', photo: 'farmers-rains', hoursAgo: 2,
    titleTe: 'వర్షాలతో రైతులకు ఆశాజనకం',
    titleEn: 'Rains revive hope for farmers in Telangana',
    summaryTe: 'చెరువులు, రిజర్వాయర్లలో నీటి మట్టం పెరగడంతో రబీ సాగుకు అనుకూల పరిస్థితులు ఏర్పడ్డాయి.',
    summaryEn: 'Improved reservoirs and fresh rainfall lift prospects for the rabi season.',
    bodyTe: body([
      'ఇటీవల కురిసిన వర్షాలతో జిల్లాలోని చెరువులు, రిజర్వాయర్లలో నీటి మట్టం పెరిగింది. దీనితో రబీ సాగుకు రైతులు ఉత్సాహం వ్యక్తం చేస్తున్నారు.',
      'విత్తనాలు, ఎరువుల అందుబాటును వ్యవసాయ శాఖ సమీక్షిస్తోంది. సాగునీటి పంపిణీలో సమన్యాయం పాటించాలని రైతులు కోరుతున్నారు.',
      'వాతావరణ శాఖ అంచనాల ప్రకారం రాబోయే రోజుల్లోనూ తేలికపాటి వర్షాలు కురిసే అవకాశం ఉంది.',
    ]),
    bodyEn: '<p>Fresh rainfall and improved reservoir levels have lifted prospects for the rabi season, giving farmers renewed hope across the district.</p>',
    tags: ['రైతులు', 'వర్షాలు', 'రబీ'], district: 'Warangal', breaking: false, views: 9860,
  },
  {
    cat: 'district', photo: 'electric-buses', hoursAgo: 3,
    titleTe: 'ఈ ఏడాది హైదరాబాద్‌కు 200 ఎలక్ట్రిక్ బస్సులు',
    titleEn: 'Hyderabad to get 200 electric buses this year',
    summaryTe: 'ఎలక్ట్రిక్ బస్సులతో చివరి మైలు ప్రయాణం మెరుగుపడుతుందని, నగర వాయు నాణ్యత మెరుగుపడుతుందని అధికారులు చెబుతున్నారు.',
    summaryEn: 'The move will strengthen last-mile connectivity across the city.',
    bodyTe: body([
      'నగరంలో చివరి మైలు ప్రయాణాన్ని మెరుగుపరిచేందుకు ఈ ఏడాది 200 ఎలక్ట్రిక్ బస్సులను తీసుకురానున్నట్లు రవాణా శాఖ ప్రకటించింది.',
      'ప్రధాన మెట్రో స్టేషన్లు, బస్ టెర్మినల్స్‌ను కలుపుతూ ఈ బస్సులు నడుస్తాయి. ఛార్జింగ్ స్టేషన్ల ఏర్పాటుకు ప్రత్యేక ప్రణాళిక రూపొందించారు.',
      'ఎలక్ట్రిక్ బస్సుల వల్ల ఇంధన ఖర్చు తగ్గడంతో పాటు కాలుష్యం కూడా తగ్గుతుందని అధికారులు తెలిపారు.',
    ]),
    bodyEn: '<p>The city will add 200 electric buses this year to strengthen last-mile connectivity, cut fuel costs and improve air quality.</p>',
    tags: ['హైదరాబాద్', 'ఎలక్ట్రిక్ బస్సులు', 'రవాణా'], district: 'Hyderabad', breaking: false, views: 11240,
  },
  {
    cat: 'district', photo: 'golconda-fort', hoursAgo: 4,
    titleTe: 'గోల్కొండ కోట ఆధునీకరణకు శ్రీకారం',
    titleEn: 'Golconda set for a heritage upgrade',
    summaryTe: 'సంరక్షణ, సందర్శకుల అనుభవాన్ని మెరుగుపరిచే ప్రణాళికతో చారిత్రక కోటకు కొత్త జీవం పోసేందుకు ఏర్పాట్లు.',
    summaryEn: 'A conservation and visitor experience plan aims to bring new life to the historic fort.',
    bodyTe: body([
      'గోల్కొండ కోటను సంరక్షించడం, సందర్శకులకు మెరుగైన అనుభవాన్ని అందించడం కోసం కొత్త ప్రణాళికను అధికారులు ప్రకటించారు.',
      'ప్రవేశద్వారం వద్ద సందర్శకుల కేంద్రం, స్పష్టమైన దిశానిర్దేశం, రాత్రిపూట ప్రత్యేక లైటింగ్ ఏర్పాటు చేయనున్నారు.',
      'పనుల తర్వాత పర్యాటకుల రద్దీ పెరుగుతుందని, స్థానిక హస్తకళాకారులకు కూడా ప్రయోజనం చేకూరుతుందని అధికారులు ఆశిస్తున్నారు.',
    ]),
    bodyEn: '<p>A conservation and visitor experience plan aims to bring new life to the historic Golconda Fort, with better amenities, signage and lighting.</p>',
    tags: ['గోల్కొండ', 'పర్యాటకం', 'వారసత్వం'], district: 'Hyderabad', breaking: false, views: 10380,
  },
  {
    cat: 'district', photo: 'laad-bazaar', hoursAgo: 5,
    titleTe: 'లాడ్ బజార్‌కు కొత్త సాంస్కృతిక రూపు',
    titleEn: 'Laad Bazaar gets a fresh cultural push',
    summaryTe: 'ప్రసిద్ధ మార్కెట్‌లో సౌకర్యాలు, పరిశుద్ధత మెరుగుపడతాయని, స్థానిక హస్తకళాకారులకు ప్రోత్సాహం లభిస్తుందని అధికారులు తెలిపారు.',
    summaryEn: 'The iconic market will see better amenities, cleaner streets and a boost for local artisans.',
    bodyTe: body([
      'చార్మినార్ సమీపంలోని లాడ్ బజార్‌లో సౌకర్యాలు మెరుగుపరిచే కార్యక్రమానికి అధికారులు శ్రీకారం చుట్టారు.',
      'పరిశుద్ధత, వెలుగులు, పాదచారుల మార్గాలు మెరుగుపడతాయి. స్థానిక హస్తకళాకారుల ఉత్పత్తులకు ప్రత్యేక స్టాల్స్ ఏర్పాటు చేయనున్నారు.',
      'మార్కెట్ సాంస్కృతిక వారసత్వాన్ని కాపాడుతూ ఆధునిక సౌకర్యాలు అందించడమే లక్ష్యమని అధికారులు తెలిపారు.',
    ]),
    bodyEn: '<p>The iconic Laad Bazaar will receive better amenities, cleaner streets and dedicated spaces for local artisans under a new cultural push.</p>',
    tags: ['లాడ్ బజార్', 'హస్తకళలు', 'హైదరాబాద్'], district: 'Hyderabad', breaking: false, views: 9240,
  },
  {
    cat: 'district', photo: 'hussain-sagar', hoursAgo: 6,
    titleTe: 'హుస్సేన్ సాగర్‌కు పెద్ద ఎత్తున అభివృద్ధి',
    titleEn: 'Hussain Sagar to see major rejuvenation',
    summaryTe: 'చెరువు నీటిని శుద్ధి చేయడం, పచ్చని నడకమార్గాలు, ప్రజా సౌకర్యాల మెరుగుదలపై కొత్త ప్రణాళిక దృష్టి పెట్టింది.',
    summaryEn: 'A new plan focuses on cleaner waters, greener walkways and improved public spaces around the lake.',
    bodyTe: body([
      'హుస్సేన్ సాగర్ చుట్టూ నీటి శుద్ధి, పచ్చదనం, ప్రజా సౌకర్యాలను మెరుగుపరిచే కొత్త ప్రణాళికను అధికారులు విడుదల చేశారు.',
      'నడకమార్గాలు, సైక్లింగ్ ట్రాక్, విశ్రాంతి స్థలాలు, మరుగుదొడ్లు, తాగునీటి సౌకర్యాలు ఏర్పాటు చేయనున్నారు. స్థానికుల సూచనలను కూడా పరిగణనలోకి తీసుకున్నారు.',
      'పర్యావరణ పరిరక్షణతో పాటు పర్యాటకంతో కూడిన అభివృద్ధి లక్ష్యమని అధికారులు తెలిపారు.',
    ]),
    bodyEn: '<p>A new plan for Hussain Sagar focuses on cleaner waters, greener walkways, cycling tracks and improved public spaces around the lake.</p>',
    tags: ['హుస్సేన్ సాగర్', 'పర్యావరణం', 'హైదరాబాద్'], district: 'Hyderabad', breaking: false, views: 10120,
  },
  {
    cat: 'district', photo: 'charminar-plaza', hoursAgo: 7,
    titleTe: 'చార్మినార్ చుట్టుపక్కల పాదచారుల ప్లాజా',
    titleEn: 'Charminar precinct set for pedestrian-first plaza',
    summaryTe: 'వారసత్వ నడకమార్గం, మెరుగైన లైటింగ్‌తో పర్యాటకుల అనుభవం మెరుగుపడుతుందని అధికారులు తెలిపారు.',
    summaryEn: 'A heritage walkway and better lighting are planned around the monument to improve the visitor experience.',
    bodyTe: body([
      'చార్మినార్ చుట్టుపక్కల ప్రాంతాన్ని పాదచారులకు అనుకూలంగా తీర్చిదిద్దే ప్రణాళికను అధికారులు ప్రకటించారు.',
      'వారసత్వ నడకమార్గం, మెరుగైన లైటింగ్, దిశానిర్దేశక సూచికలు, విశ్రాంతి స్థలాలు ఏర్పాటు చేయనున్నారు.',
      'పర్యాటకుల అనుభవం మెరుగుపడటంతో పాటు స్థానిక వ్యాపారులకూ ప్రయోజనం చేకూరుతుందని అధికారులు ఆశిస్తున్నారు.',
    ]),
    bodyEn: '<p>A heritage walkway, better lighting and visitor signage are planned around Charminar to create a pedestrian-first plaza.</p>',
    tags: ['చార్మినార్', 'పర్యాటకం', 'హైదరాబాద్'], district: 'Hyderabad', breaking: false, views: 8640,
  },
  {
    cat: 'technology', photo: 'hitec-hiring', hoursAgo: 8,
    titleTe: 'హైటెక్ సిటీలో ఏఐ, క్లౌడ్ నియామకాలు పెరుగుతున్నాయి',
    titleEn: 'HITEC City firms step up hiring for AI and cloud teams',
    summaryTe: 'క్లౌడ్, డేటా, ఆర్టిఫిషియల్ ఇంటెలిజెన్స్ నైపుణ్యాలకు డిమాండ్ పెరుగుతుండటంతో హైదరాబాద్‌లోని టెక్ కంపెనీలు జట్లను విస్తరిస్తున్నాయి.',
    summaryEn: 'Technology firms in Hyderabad are expanding teams as demand grows for cloud, data and artificial intelligence skills.',
    bodyTe: body([
      'హైటెక్ సిటీలోని టెక్నాలజీ కంపెనీలు క్లౌడ్, డేటా, ఆర్టిఫిషియల్ ఇంటెలిజెన్స్ విభాగాల్లో నియామకాలను పెంచుతున్నాయి.',
      'కొత్త ప్రాజెక్టుల కోసం ఇంజినీర్లు, డేటా సైంటిస్టులు, ప్రొడక్ట్ నిపుణులకు డిమాండ్ ఉందని కంపెనీలు తెలిపాయి.',
      'స్థానిక యువతకు నైపుణ్య శిక్షణ కార్యక్రమాలు నిర్వహించి ఉద్యోగ అవకాశాలు పెంచాలని పరిశ్రమ సంఘాలు సూచిస్తున్నాయి.',
    ]),
    bodyEn: '<p>Technology firms in Hyderabad are expanding teams as demand grows for cloud, data and artificial intelligence skills.</p>',
    tags: ['హైటెక్ సిటీ', 'ఏఐ', 'ఉద్యోగాలు'], district: 'Hyderabad', breaking: false, views: 9480,
  },
];

const EXTRA_PHOTO_ALT: Record<string, string> = {
  'tirumala-temple': 'Tirumala hills and temple view',
  'kuchipudi-dance': 'Kuchipudi classical dance performance',
  'diwali-festival': 'Festival lights and rangoli celebrations',
  'vizag-shipyard': 'Visakhapatnam shipyard and coast',
  'nagarjuna-dam': 'Nagarjuna Sagar Dam',
  'hospital-ward': 'Government hospital ward in India',
  'qutb-tombs': 'Qutb Shahi tombs in Hyderabad',
  'amaravati-highcourt': 'Andhra Pradesh High Court in Amaravati',
};

// Older demo databases were seeded with gradient cover images (demo/cover-*).
// This maps those placeholder keys to the real editorial photographs so the
// development dataset never shows gradient placeholders.
const LEGACY_COVER_PHOTO: Record<string, string> = {
  smartphone: 'technology-digital', itpark: 'technology-digital', library: 'technology-digital',
  metro: 'metro-expansion', tirupati: 'tirumala-temple', veggies: 'lifestyle-health',
  streetfood: 'lifestyle-health', family: 'lifestyle-health', court: 'politics-budget',
  theatre: 'cinema-film', cinema: 'cinema-film', awards: 'cinema-film', monsoon: 'city-rain',
  charminar: 'charminar-plaza', business: 'business-credit', handicraft: 'business-credit',
  athletics: 'sports-cricket', sports: 'sports-cricket', un: 'politics-budget',
  procession: 'diwali-festival', amaravati: 'amaravati-highcourt', golconda: 'golconda-fort',
  hussainsagar: 'hussain-sagar', hospital: 'hospital-ward', diwali: 'diwali-festival',
  guntur: 'farmers-rains', college: 'hospital-ward', kuchipudi: 'kuchipudi-dance',
  dam: 'nagarjuna-dam', police: 'electric-buses', vizag: 'vizag-shipyard',
};

const CATEGORY_FALLBACK_PHOTO: Record<string, string> = {
  politics: 'politics-budget', cinema: 'cinema-film', sports: 'sports-cricket', business: 'business-credit',
  technology: 'technology-digital', lifestyle: 'lifestyle-health', 'photo-gallery': 'city-rain',
  district: 'farmers-market', editorial: 'editorial-newspaper', telangana: 'metro-expansion',
  'andhra-pradesh': 'amaravati-highcourt', local: 'charminar-plaza', family: 'lifestyle-health',
  international: 'politics-budget',
};

function makeSvg(label: string, from: string, to: string, wide = true): string {
  const w = wide ? 1600 : 1200;
  const h = wide ? 900 : 1600;
  const circles = [0, 1, 2, 3].map((i) => {
    const cx = w * (0.18 + i * 0.22);
    const cy = h * (0.28 + (i % 2) * 0.32);
    const r = wide ? 120 + i * 34 : 100 + i * 28;
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#ffffff" opacity="0.08"/>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + from + '"/><stop offset="1" stop-color="' + to + '"/></linearGradient></defs>' +
    '<rect width="' + w + '" height="' + h + '" fill="url(#g)"/>' + circles +
    '<rect x="' + (w * 0.08) + '" y="' + (h * 0.7) + '" width="' + (w * 0.18) + '" height="10" rx="5" fill="#ffffff" opacity="0.85"/>' +
    '<text x="' + (w * 0.08) + '" y="' + (h * 0.62) + '" fill="#ffffff" font-family="Arial, sans-serif" font-size="' + (wide ? 58 : 46) + '" font-weight="700">' + label + '</text>' +
    '<text x="' + (w * 0.08) + '" y="' + (h * 0.78) + '" fill="#ffffff" opacity="0.75" font-family="Arial, sans-serif" font-size="' + (wide ? 28 : 22) + '">DEMO VARTHA</text>' +
    '</svg>';
}

async function saveImage(name: string, svg: string): Promise<{ key: string; variants: Record<string, string>; width: number; height: number; size: number }> {
  const dir = path.join(uploads, 'demo');
  fs.mkdirSync(dir, { recursive: true });
  const base = sharp(Buffer.from(svg));
  const meta = await base.metadata();
  const variants: Record<string, string> = {};
  for (const width of [320, 640, 1024, 1600]) {
    const target = width > (meta.width ?? 1600) ? (meta.width ?? 1600) : width;
    const key = 'demo/' + name + '-' + width + '.webp';
    const file = path.join(uploads, key);
    const info = await sharp(Buffer.from(svg)).resize({ width: target, withoutEnlargement: false }).webp({ quality: 82 }).toFile(file);
    variants[String(width)] = key;
    if (width === 1600) return { key, variants, width: info.width, height: info.height, size: info.size };
  }
  const fallback = 'demo/' + name + '-1024.webp';
  const info = await sharp(path.join(uploads, fallback)).metadata();
  return { key: fallback, variants, width: info.width ?? 1024, height: info.height ?? 576, size: 0 };
}

const seedAssetsDir = path.join(root, 'apps', 'api', 'seed-assets');

function photoCredits(): Record<string, string> {
  try {
    const rows = JSON.parse(fs.readFileSync(path.join(seedAssetsDir, 'sources.json'), 'utf8')) as Array<{ key: string; artist?: string; license?: string }>;
    return Object.fromEntries(rows.map((row) => [
      row.key,
      [row.artist, row.license ? 'Wikimedia Commons (' + row.license + ')' : 'Wikimedia Commons'].filter(Boolean).join(' / '),
    ]));
  } catch {
    return {};
  }
}

async function savePhoto(name: string, photoKey: string): Promise<{ key: string; variants: Record<string, string>; width: number; height: number; size: number }> {
  const source = path.join(seedAssetsDir, photoKey + '.webp');
  if (!fs.existsSync(source)) throw new Error('Seed photo missing: ' + source);
  const dir = path.join(uploads, 'demo');
  fs.mkdirSync(dir, { recursive: true });
  const variants: Record<string, string> = {};
  let info = { width: 1600, height: 900, size: 0 };
  for (const width of [320, 640, 1024, 1600]) {
    const key = 'demo/photo-' + name + '-' + width + '.webp';
    const file = path.join(uploads, key);
    const out = await sharp(source).resize({ width, withoutEnlargement: false }).webp({ quality: 82 }).toFile(file);
    variants[String(width)] = key;
    info = { width: out.width, height: out.height, size: out.size };
  }
  return { key: 'demo/photo-' + name + '-1600.webp', variants, width: info.width, height: info.height, size: info.size };
}

async function main(): Promise<void> {
  const ds = createDataSource();
  await ds.initialize();
  const now = new Date();
  const plans = new Map<string, Plan>();
  for (const seed of PLAN_SEEDS) {
    let plan = await ds.getRepository(Plan).findOne({ where: { code: seed.code } });
    if (!plan) plan = ds.getRepository(Plan).create({ isActive: true });
    Object.assign(plan, { ...seed, features: [...seed.features], isActive: plan.isActive !== false });
    plan = await ds.getRepository(Plan).save(plan);
    plans.set(seed.code, plan);
  }
  const growth = plans.get('growth') as Plan;

  let superAdmin = await ds.getRepository(User).findOne({ where: { email: env.SEED_SUPER_EMAIL } });
  if (!superAdmin) {
    superAdmin = await ds.getRepository(User).save(ds.getRepository(User).create({
      tenantId: null, name: 'Platform Owner', email: env.SEED_SUPER_EMAIL,
      passwordHash: await argon2.hash(env.SEED_SUPER_PASSWORD, { type: argon2.argon2id }),
      role: 'super_admin', isActive: true, preferences: {},
    }));
    console.log('Created platform owner ' + superAdmin.email);
  } else {
    superAdmin.passwordHash = await argon2.hash(env.SEED_SUPER_PASSWORD, { type: argon2.argon2id });
    await ds.getRepository(User).save(superAdmin);
  }

  let tenant = await ds.getRepository(Tenant).findOne({ where: { slug: 'demo' }, withDeleted: true });
  if (!tenant) {
    tenant = await ds.getRepository(Tenant).save(ds.getRepository(Tenant).create({
      slug: 'demo', name: 'డెమో వార్త', primaryDomain: 'demo.' + env.PLATFORM_DOMAIN, status: 'active', planId: growth.id, planCode: growth.code,
      planInterval: 'monthly', publicLanguage: 'te', dashboardLanguage: 'en', contentLanguage: 'te',
      onboardingStep: 10, onboardingCompleted: true,
      trialEndsAt: new Date(now.getTime() + 365 * 86400000),
      settings: {
        siteNameTe: 'డెమో వార్త', siteNameEn: 'Demo Vartha', language: 'te', theme: 'classic',
        primaryColor: '#ff4b39', accentColor: '#ff4b39', timezone: 'Asia/Kolkata', commentsEnabled: true,
        breakingExpiryHours: 6, epaperFreeDays: 3, aboutTe: 'స్థానిక వార్తలకు ప్రాధాన్యం ఇచ్చే స్వతంత్ర డిజిటల్ పత్రిక.',
        contactEmail: 'newsroom@demo.test', contactPhone: '+91 00000 00000', addressTe: 'హైదరాబాద్, తెలంగాణ',
        socialLinks: { facebook: '', x: '', youtube: '', instagram: '' }, newsletterEnabled: true, adsEnabled: false,
        seoTitle: 'డెమో వార్త - తాజా తెలుగు వార్తలు', seoDescription: 'తెలంగాణ, ఆంధ్రప్రదేశ్ తాజా వార్తలు, రాజకీయం, సినిమా, క్రీడలు, వ్యాపారం.',
      },
      branding: {
        theme: 'classic', primaryColor: '#ff4b39', accentColor: '#ff4b39', logoText: 'డెమో వార్త',
        taglineTe: 'నిజమైన వార్తలు, మీ ఊరి నుంచి', taglineEn: 'Trusted local news, every day',
        faviconKey: null, ogImageKey: null,
      },
      storageUsedBytes: 0, bandwidthUsedBytes: 0, readerSubscriptionPrice: '99',
    }));
  } else {
    tenant.status = 'active';
    tenant.planId = growth.id;
    tenant.planCode = growth.code;
    tenant.primaryDomain = tenant.primaryDomain ?? 'demo.' + env.PLATFORM_DOMAIN;
    tenant.publicLanguage = tenant.publicLanguage || 'te';
    tenant.dashboardLanguage = 'en';
    tenant.contentLanguage = tenant.contentLanguage || 'te';
    const settings = { ...(tenant.settings ?? {}) } as Record<string, unknown>;
    const branding = { ...(tenant.branding ?? {}) } as Record<string, unknown>;
    settings.primaryColor = '#ff4b39';
    settings.accentColor = '#ff4b39';
    branding.primaryColor = '#ff4b39';
    branding.accentColor = '#ff4b39';
    branding.logoText = branding.logoText || 'డెమో వార్త';
    tenant.settings = settings;
    tenant.branding = branding;
    await ds.getRepository(Tenant).save(tenant);
  }

  let admin = await ds.getRepository(User).findOne({ where: { email: 'admin@demo.test' } });
  if (!admin) {
    admin = await ds.getRepository(User).save(ds.getRepository(User).create({
      tenantId: tenant.id, name: 'డెమో ఎడిటర్', email: 'admin@demo.test',
      passwordHash: await argon2.hash(env.SEED_TENANT_PASSWORD, { type: argon2.argon2id }),
      role: 'tenant_admin', isActive: true, preferences: {},
    }));
  } else {
    admin.tenantId = tenant.id;
    admin.passwordHash = await argon2.hash(env.SEED_TENANT_PASSWORD, { type: argon2.argon2id });
    admin.preferences = { dashboardLanguage: 'en', ...(admin.preferences ?? {}) };
    await ds.getRepository(User).save(admin);
  }

  let reader = await ds.getRepository(User).findOne({ where: { email: 'reader@demo.test' } });
  if (!reader) {
    reader = await ds.getRepository(User).save(ds.getRepository(User).create({
      tenantId: tenant.id, name: 'డెమో పాఠకుడు', email: 'reader@demo.test',
      passwordHash: await argon2.hash(env.SEED_READER_PASSWORD, { type: argon2.argon2id }),
      role: 'reader', isActive: true, preferences: { newsletter: true },
    }));
  }

  let domain = await ds.getRepository(TenantDomain).findOne({ where: { domain: 'demo.' + env.PLATFORM_DOMAIN } });
  const certificateExpiry = new Date(now.getTime() + 90 * 86400000);
  if (!domain) {
    domain = ds.getRepository(TenantDomain).create({
      tenantId: tenant.id, domain: 'demo.' + env.PLATFORM_DOMAIN, kind: 'platform', isPrimary: true, status: 'ssl_active',
      sslStatus: 'issued', sslIssuedAt: now, sslExpiresAt: certificateExpiry, activatedAt: now,
      expiresAt: new Date(now.getTime() + 365 * 86400000),
      verificationToken: 'np-demo-local', lastCheckedAt: now, dnsLastVerifiedAt: now,
    });
  } else {
    domain.kind = 'platform';
    domain.isPrimary = true;
    domain.status = 'ssl_active';
    domain.sslStatus = 'issued';
    domain.sslIssuedAt = domain.sslIssuedAt ?? now;
    domain.sslExpiresAt = certificateExpiry;
    domain.activatedAt = domain.activatedAt ?? now;
    domain.expiresAt = domain.expiresAt ?? new Date(now.getTime() + 365 * 86400000);
  }
  await ds.getRepository(TenantDomain).save(domain);
  if (!(await ds.getRepository(TenantSubscription).findOne({ where: { tenantId: tenant.id } }))) {
    await ds.getRepository(TenantSubscription).save(ds.getRepository(TenantSubscription).create({
      tenantId: tenant.id, planCode: growth.code, interval: 'monthly', provider: 'manual', status: 'active', amount: 0,
      currentPeriodStart: now, currentPeriodEnd: new Date(now.getTime() + 365 * 86400000), metadata: { demo: true },
    }));
  }

  const categoryMap = new Map<string, Category>();
  for (const seed of CATEGORY_SEEDS) {
    let category = await ds.getRepository(Category).findOne({ where: { tenantId: tenant.id, slug: seed.slug } });
    if (!category) {
      category = await ds.getRepository(Category).save(ds.getRepository(Category).create({
        tenantId: tenant.id, slug: seed.slug, nameTe: seed.te, nameEn: seed.en, color: seed.color,
        sortOrder: seed.sortOrder, isActive: true, showInMenu: true,
      }));
    }
    categoryMap.set(seed.slug, category);
  }
  const districtMap = new Map<string, District>();
  for (const seed of DISTRICT_SEEDS) {
    let district = await ds.getRepository(District).findOne({ where: { tenantId: tenant.id, slug: seed.slug } });
    if (!district) {
      district = await ds.getRepository(District).save(ds.getRepository(District).create({
        tenantId: tenant.id, name: seed.name, slug: seed.slug, state: seed.state, sortOrder: 0, isActive: true,
      }));
    }
    districtMap.set(seed.name, district);
  }
  const menuSlugs = ['politics', 'cinema', 'sports', 'business', 'technology', 'lifestyle', 'district', 'editorial'];
  const navItems = menuSlugs.flatMap((slug, index) => {
    const cat = CATEGORY_SEEDS.find((c) => c.slug === slug);
    return cat ? [{ labelTe: cat.te, labelEn: cat.en, url: '/category/' + cat.slug, sortOrder: index, isActive: true, children: [] }] : [];
  });
  const headerMenu = await ds.getRepository(Menu).findOne({ where: { tenantId: tenant.id, location: 'header' } });
  if (!headerMenu) {
    await ds.getRepository(Menu).save(ds.getRepository(Menu).create({ tenantId: tenant.id, name: 'Main navigation', location: 'header', items: navItems, isActive: true }));
  } else if (JSON.stringify(headerMenu.items) !== JSON.stringify(navItems)) {
    headerMenu.items = navItems;
    headerMenu.isActive = true;
    await ds.getRepository(Menu).save(headerMenu);
  }
  const blockDefs = [
    { type: 'hero', titleTe: 'ముఖ్యాంశాలు', titleEn: 'Top Stories', sortOrder: 1, categoryId: null },
    { type: 'latest', titleTe: 'తాజా వార్తలు', titleEn: 'Latest', sortOrder: 2, categoryId: null },
    { type: 'category', titleTe: 'రాజకీయం', titleEn: 'Politics', sortOrder: 3, categoryId: categoryMap.get('politics')?.id ?? null },
    { type: 'popular', titleTe: 'అత్యధికంగా చదివినవి', titleEn: 'Most read', sortOrder: 4, categoryId: null },
    { type: 'category', titleTe: 'సినిమా', titleEn: 'Cinema', sortOrder: 5, categoryId: categoryMap.get('cinema')?.id ?? null },
    { type: 'photos', titleTe: 'ఫొటోలు', titleEn: 'Photos', sortOrder: 6, categoryId: null },
  ];
  for (const block of blockDefs) {
    if (!(await ds.getRepository(HomepageBlock).findOne({ where: { tenantId: tenant.id, type: block.type, sortOrder: block.sortOrder } }))) {
      await ds.getRepository(HomepageBlock).save(ds.getRepository(HomepageBlock).create({ tenantId: tenant.id, ...block, isActive: true, config: {} }));
    }
  }
  for (const page of [
    { slug: 'about', titleTe: 'మా గురించి', titleEn: 'About us', bodyTe: '<p>డెమో వార్త స్థానిక వార్తలకు ప్రాధాన్యం ఇచ్చే స్వతంత్ర డిజిటల్ పత్రిక. నిజాయితీ, నిష్పక్షపాతం మా విలువలు.</p>' },
    { slug: 'contact', titleTe: 'సంప్రదించండి', titleEn: 'Contact', bodyTe: '<p>వార్తల సూచనలు, ప్రకటనల విచారణల కోసం newsroom@demo.test కు రాయండి.</p>' },
    { slug: 'privacy', titleTe: 'గోప్యతా విధానం', titleEn: 'Privacy', bodyTe: '<p>మేము అందించే సేవలకు అవసరమైన కనీస సమాచారాన్ని మాత్రమే సేకరిస్తాము.</p>' },
    { slug: 'terms', titleTe: 'నిబంధనలు', titleEn: 'Terms', bodyTe: '<p>ఈ వెబ్‌సైట్‌ను ఉపయోగించడం ద్వారా మీరు మా నిబంధనలకు అంగీకరిస్తారు.</p>' },
  ]) {
    if (!(await ds.getRepository(StaticPage).findOne({ where: { tenantId: tenant.id, slug: page.slug } }))) {
      await ds.getRepository(StaticPage).save(ds.getRepository(StaticPage).create({ tenantId: tenant.id, ...page, isPublished: true }));
    }
  }

  {
    const credits = photoCredits();
    const photoMedia = new Map<string, Media>();
    const photoAlt = new Map<string, string>();
    for (const seed of ARTICLE_SEEDS) photoAlt.set(seed.photo, seed.titleEn);
    for (const [key, alt] of Object.entries(EXTRA_PHOTO_ALT)) photoAlt.set(key, alt);
    const photoKeys = [...new Set([...ARTICLE_SEEDS.map((seed) => seed.photo), ...Object.keys(EXTRA_PHOTO_ALT)])];
    for (const photoKey of photoKeys) {
      const asset = await savePhoto(photoKey, photoKey);
      const alt = photoAlt.get(photoKey) ?? photoKey;
      const credit = credits[photoKey] ?? 'Wikimedia Commons';
      const mediaRepo = ds.getRepository(Media);
      let media = await mediaRepo.findOne({ where: { tenantId: tenant.id, key: asset.key } });
      if (!media) {
        media = await mediaRepo.save(mediaRepo.create({
          tenantId: tenant.id, key: asset.key, kind: 'image', mime: 'image/webp', size: asset.size,
          width: asset.width, height: asset.height, alt, caption: alt, credit,
          focalX: '0.5', focalY: '0.5', variants: asset.variants,
          originalKey: null, createdBy: admin.id,
        }));
      } else {
        media.width = asset.width;
        media.height = asset.height;
        media.size = asset.size;
        media.alt = alt;
        media.caption = alt;
        media.credit = credit;
        media.variants = asset.variants;
        await mediaRepo.save(media);
      }
      photoMedia.set(photoKey, media);
    }
    let offset = 0;
    for (const seed of ARTICLE_SEEDS) {
      const offsetForSeed = offset;
      offset += 5;
      const category = (categoryMap.get(seed.cat) ?? categoryMap.get('politics')) as Category;
      const media = photoMedia.get(seed.photo) ?? null;
      const credit = credits[seed.photo] ?? 'Wikimedia Commons';
      const existingSeed = await ds.getRepository(Article).findOne({ where: { tenantId: tenant.id, titleEn: seed.titleEn } });
      if (existingSeed) {
        let changed = false;
        // Backfill mobile experience fields for databases seeded before they existed.
        if (!existingSeed.shortSummaryTe) {
          existingSeed.shortSummaryTe = seed.summaryTe.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
          changed = true;
        }
        // Repair categories that fell back to politics before the category existed.
        if (existingSeed.categoryId !== category.id) {
          existingSeed.categoryId = category.id;
          changed = true;
        }
        const currentImage = existingSeed.imageId
          ? await ds.getRepository(Media).findOne({ where: { id: existingSeed.imageId, tenantId: tenant.id } })
          : null;
        const placeholderImage = !currentImage || currentImage.key.startsWith('demo/cover-');
        if (placeholderImage && media) {
          existingSeed.imageId = media.id;
          existingSeed.mobileImageId = media.id;
          existingSeed.imageCaption = media.caption;
          existingSeed.imageCredit = credit;
          changed = true;
        } else if (!existingSeed.mobileImageId && existingSeed.imageId) {
          existingSeed.mobileImageId = existingSeed.imageId;
          changed = true;
        }
        if (changed) await ds.getRepository(Article).save(existingSeed);
        // Keep the demo breaking spot item live even when the article already exists.
        if (seed.breaking) {
          const spotRepo = ds.getRepository(SpotNews);
          const existingSpot = await spotRepo.findOne({ where: { tenantId: tenant.id, headlineTe: seed.titleTe } });
          if (existingSpot) {
            let spotChanged = false;
            if (!existingSpot.expiresAt || existingSpot.expiresAt.getTime() <= Date.now() || existingSpot.status !== 'published') {
              existingSpot.status = 'published';
              existingSpot.expiresAt = new Date(Date.now() + 72 * 3600000);
              if (!existingSpot.publishedAt) existingSpot.publishedAt = existingSeed.publishedAt ?? new Date();
              spotChanged = true;
            }
            if (placeholderImage && media && existingSpot.imageId !== media.id) {
              existingSpot.imageId = media.id;
              spotChanged = true;
            }
            if (spotChanged) await spotRepo.save(existingSpot);
          } else {
            await spotRepo.save(spotRepo.create({
              tenantId: tenant.id, headlineTe: seed.titleTe, summaryTe: seed.summaryTe, categoryId: category.id,
              districtId: existingSeed.districtId, imageId: media?.id ?? existingSeed.imageId,
              videoUrl: null, audioId: null, credit, isBreaking: true, status: 'published',
              publishedAt: existingSeed.publishedAt ?? new Date(), createdBy: admin.id, approvedBy: admin.id, approvedAt: new Date(),
              expiresAt: new Date(Date.now() + 72 * 3600000),
            }));
          }
        }
        continue;
      }
      const publishedAt = seed.hoursAgo != null
        ? new Date(now.getTime() - seed.hoursAgo * 3600000)
        : new Date(now.getTime() - offsetForSeed * 3600000 - 20 * 60000);
      const slug = seed.titleEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) + '-' + (1000 + offsetForSeed);
      const article = await ds.getRepository(Article).save(ds.getRepository(Article).create({
        tenantId: tenant.id, titleTe: seed.titleTe, titleEn: seed.titleEn, slug,
        summaryTe: seed.summaryTe, summaryEn: seed.summaryEn, bodyTe: seed.bodyTe, bodyEn: seed.bodyEn,
        shortSummaryTe: seed.summaryTe.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150),
        categoryId: category.id, districtId: seed.district ? districtMap.get(seed.district)?.id ?? null : null,
        authorId: admin.id, imageId: media?.id ?? null, mobileImageId: media?.id ?? null, imageCaption: media?.caption ?? null, imageCredit: credit,
        status: 'published', isBreaking: seed.breaking, sendPush: false, publishedAt, scheduledAt: null,
        seoTitle: seed.titleTe, seoDescription: seed.summaryTe.replace(/<[^>]+>/g, '').slice(0, 160),
        canonicalUrl: null, allowComments: true, isPremium: false, views: seed.views, readingMinutes: 3,
        source: 'డెమో వార్త', createdBy: admin.id, updatedBy: admin.id, revision: 1,
      }));
      for (const tagName of seed.tags) {
        const tagSlug = tagName.toLowerCase().replace(/\s+/g, '-').slice(0, 80);
        let tag = await ds.getRepository(Tag).findOne({ where: { tenantId: tenant.id, slug: tagSlug } });
        if (!tag) tag = await ds.getRepository(Tag).save(ds.getRepository(Tag).create({ tenantId: tenant.id, slug: tagSlug, name: tagName }));
        if (!(await ds.getRepository(ArticleTag).findOne({ where: { tenantId: tenant.id, articleId: article.id, tagId: tag.id } }))) {
          await ds.getRepository(ArticleTag).save(ds.getRepository(ArticleTag).create({ tenantId: tenant.id, articleId: article.id, tagId: tag.id }));
        }
      }
      if (seed.breaking) {
        await ds.getRepository(SpotNews).save(ds.getRepository(SpotNews).create({
          tenantId: tenant.id, headlineTe: seed.titleTe, summaryTe: seed.summaryTe, categoryId: category.id,
          districtId: seed.district ? districtMap.get(seed.district)?.id ?? null : null, imageId: media?.id ?? null,
          videoUrl: null, audioId: null, credit, isBreaking: true, status: 'published',
          publishedAt, createdBy: admin.id, approvedBy: admin.id, approvedAt: publishedAt,
          expiresAt: new Date(publishedAt.getTime() + 72 * 3600000),
        }));
      }
    }
    // Replace legacy gradient covers on older demo articles with real photos.
    const categorySlugById = new Map([...categoryMap.entries()].map(([slug, cat]) => [cat.id, slug]));
    const legacyPhotoFor = (mediaKey: string, categoryId: string): Media | null => {
      const match = mediaKey.match(/^demo\/cover-([a-z0-9-]+?)-(?:320|640|1024|1600)\.webp$/i);
      const coverSlug = match?.[1] ?? '';
      const fallback = CATEGORY_FALLBACK_PHOTO[categorySlugById.get(categoryId) ?? ''] ?? 'politics-budget';
      return photoMedia.get(LEGACY_COVER_PHOTO[coverSlug] ?? fallback) ?? null;
    };
    const allArticles = await ds.getRepository(Article).find({ where: { tenantId: tenant.id } });
    for (const legacy of allArticles) {
      if (!legacy.imageId) continue;
      const oldMedia = await ds.getRepository(Media).findOne({ where: { id: legacy.imageId, tenantId: tenant.id } });
      if (!oldMedia || !oldMedia.key.startsWith('demo/cover-')) continue;
      const mapped = legacyPhotoFor(oldMedia.key, legacy.categoryId);
      if (!mapped) continue;
      legacy.imageId = mapped.id;
      legacy.mobileImageId = mapped.id;
      legacy.imageCaption = mapped.caption;
      legacy.imageCredit = mapped.credit ?? 'Wikimedia Commons';
      await ds.getRepository(Article).save(legacy);
    }
    const legacySpots = await ds.getRepository(SpotNews).find({ where: { tenantId: tenant.id } });
    for (const spot of legacySpots) {
      if (!spot.imageId) continue;
      const oldMedia = await ds.getRepository(Media).findOne({ where: { id: spot.imageId, tenantId: tenant.id } });
      if (!oldMedia || !oldMedia.key.startsWith('demo/cover-')) continue;
      const mapped = legacyPhotoFor(oldMedia.key, spot.categoryId);
      if (!mapped) continue;
      spot.imageId = mapped.id;
      await ds.getRepository(SpotNews).save(spot);
    }
    const firstArticle = await ds.getRepository(Article).findOne({ where: { tenantId: tenant.id, status: 'published' }, order: { publishedAt: 'DESC' } });
    if (firstArticle && !(await ds.getRepository(Comment).findOne({ where: { tenantId: tenant.id, articleId: firstArticle.id } }))) {
      await ds.getRepository(Comment).save(ds.getRepository(Comment).create({
        tenantId: tenant.id, articleId: firstArticle.id, userId: reader.id, parentId: null,
        body: 'మంచి కవరేజ్. స్థానిక విషయాలపై మరిన్ని వార్తలు రావాలని కోరుతున్నాను.', authorName: reader.name,
        status: 'approved', ip: null,
      }));
    }
  }

  const existingEdition = await ds.getRepository(EpaperEdition).findOne({ where: { tenantId: tenant.id, publishDate: now.toISOString().slice(0, 10) } });
  if (!existingEdition) {
    const edition = await ds.getRepository(EpaperEdition).save(ds.getRepository(EpaperEdition).create({
      tenantId: tenant.id, editionName: 'డెమో వార్త ఈ-పేపర్', editionSlug: 'main',
      publishDate: now.toISOString().slice(0, 10), isPremium: false, status: 'ready', pageCount: 2,
      pdfKey: null, pagesPrefix: 'demo/epaper/' + now.toISOString().slice(0, 10) + '/', error: null,
      createdBy: admin.id, readyAt: now,
    }));
    for (let pageNo = 1; pageNo <= 2; pageNo += 1) {
      const svg = makeSvg('PAGE ' + pageNo, pageNo === 1 ? '#7f1d1d' : '#1e3a8a', '#f59e0b', false);
      const asset = await saveImage('epaper-page-' + pageNo, svg);
      await ds.getRepository(EpaperPage).save(ds.getRepository(EpaperPage).create({
        tenantId: tenant.id, editionId: edition.id, pageNumber: pageNo,
        thumbKey: asset.variants['320'], medKey: asset.variants['1024'], highKey: asset.key,
        width: 1200, height: 1600, hotspots: [],
      }));
    }
  }

  console.log('Seed complete.');
  console.log('Platform owner: ' + env.SEED_SUPER_EMAIL + ' / ' + env.SEED_SUPER_PASSWORD);
  console.log('Tenant admin: admin@demo.test / ' + env.SEED_TENANT_PASSWORD);
  console.log('Reader: reader@demo.test / ' + env.SEED_READER_PASSWORD);
  console.log('Demo site: http://demo.' + env.PLATFORM_DOMAIN + ':3000');
  await ds.destroy();
}

main().catch((error) => { console.error(error); process.exit(1); });