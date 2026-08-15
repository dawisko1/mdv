// noinspection SpellCheckingInspection

import type { DictionaryPort } from '../contracts'

/**
 * Frequent English misspellings mapped to their correction.
 *
 * The list is deliberately small and high precision: a full word list would
 * flag domain jargon, which is noisier than useful in a technical document.
 */
const CORRECTIONS: Readonly<Record<string, string>> = {
  abscence: 'absence',
  accomodate: 'accommodate',
  acheive: 'achieve',
  acheived: 'achieved',
  acknowlege: 'acknowledge',
  aquire: 'acquire',
  adress: 'address',
  agressive: 'aggressive',
  alot: 'a lot',
  ammount: 'amount',
  apparant: 'apparent',
  arguement: 'argument',
  assasin: 'assassin',
  attatched: 'attached',
  becuase: 'because',
  begining: 'beginning',
  beleive: 'believe',
  belive: 'believe',
  bizzare: 'bizarre',
  calender: 'calendar',
  catagory: 'category',
  cemetary: 'cemetery',
  changable: 'changeable',
  collegue: 'colleague',
  comming: 'coming',
  commited: 'committed',
  compatable: 'compatible',
  completly: 'completely',
  concious: 'conscious',
  conected: 'connected',
  consistant: 'consistent',
  definately: 'definitely',
  dependant: 'dependent',
  desicion: 'decision',
  diffrent: 'different',
  dissapear: 'disappear',
  dissapoint: 'disappoint',
  embarass: 'embarrass',
  enviroment: 'environment',
  equipement: 'equipment',
  excelent: 'excellent',
  existance: 'existence',
  experiance: 'experience',
  explaination: 'explanation',
  familar: 'familiar',
  finaly: 'finally',
  foriegn: 'foreign',
  freind: 'friend',
  fullfil: 'fulfil',
  garantee: 'guarantee',
  goverment: 'government',
  grammer: 'grammar',
  happend: 'happened',
  harrass: 'harass',
  hierachy: 'hierarchy',
  humourous: 'humorous',
  independant: 'independent',
  interupt: 'interrupt',
  irrelevent: 'irrelevant',
  knowlege: 'knowledge',
  liason: 'liaison',
  libary: 'library',
  maintainance: 'maintenance',
  managment: 'management',
  millenium: 'millennium',
  neccessary: 'necessary',
  necesary: 'necessary',
  noticable: 'noticeable',
  occassion: 'occasion',
  occured: 'occurred',
  occurance: 'occurrence',
  paralell: 'parallel',
  particularily: 'particularly',
  perseverence: 'perseverance',
  persistant: 'persistent',
  posession: 'possession',
  prefered: 'preferred',
  priviledge: 'privilege',
  probaly: 'probably',
  proccess: 'process',
  publically: 'publicly',
  recieve: 'receive',
  recieved: 'received',
  recomend: 'recommend',
  refered: 'referred',
  relevent: 'relevant',
  religous: 'religious',
  remeber: 'remember',
  repitition: 'repetition',
  resistence: 'resistance',
  responsability: 'responsibility',
  rythm: 'rhythm',
  seperate: 'separate',
  seperated: 'separated',
  seige: 'siege',
  succesful: 'successful',
  successfull: 'successful',
  supercede: 'supersede',
  supress: 'suppress',
  surpise: 'surprise',
  teh: 'the',
  temperture: 'temperature',
  threshhold: 'threshold',
  tommorow: 'tomorrow',
  truely: 'truly',
  unfortunatly: 'unfortunately',
  untill: 'until',
  useable: 'usable',
  usualy: 'usually',
  vaccum: 'vacuum',
  wich: 'which',
  wierd: 'weird',
  writting: 'writing',
  yeild: 'yield',
}

/**
 * Dictionary backed by a curated misspelling table.
 *
 * Bound in the container behind {@link DictionaryPort}, so a full word list or
 * a remote language service can replace it without touching the rules.
 */
export class MisspellingDictionary implements DictionaryPort {
  private readonly corrections: Map<string, string>

  /**
   * Creates the dictionary.
   *
   * @param extra - Additional misspelling to correction pairs.
   */
  public constructor(extra: Readonly<Record<string, string>> = {}) {
    this.corrections = new Map(Object.entries({ ...CORRECTIONS, ...extra }))
  }

  /** {@inheritDoc DictionaryPort.enabled} */
  public get enabled(): boolean {
    return this.corrections.size > 0
  }

  /** {@inheritDoc DictionaryPort.isKnown} */
  public isKnown(word: string): boolean {
    return !this.corrections.has(word)
  }

  /** {@inheritDoc DictionaryPort.suggest} */
  public suggest(word: string): readonly string[] {
    const correction = this.corrections.get(word)
    return correction ? [correction] : []
  }
}
