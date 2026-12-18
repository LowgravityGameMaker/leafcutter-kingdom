const GAME_CONFIG = {
  GRID_COLS: 4,
  GRID_ROWS: 5,
  SUB_TICK_MS: 5000,
  TICKS_PER_DAY: 24,
  DAYS_PER_SEASON: 30,
  OPTIMAL_TEMP: 25.0,
  OPTIMAL_HUMID_MIN: 90,
  OPTIMAL_HUMID_MAX: 95,
  EXPAND_BASE_ANTS: 30,
  EXPAND_STEP_ANTS: 25,
  MATING_SUCCESS_CHANCE: 0.0005
};

const ROOM_TYPES = {
  queen: { id: "queen", name: "여왕의 방", caste: "gardener", task: "nursery", desc: "여왕개미가 산란하는 중심 방" },
  storage: { id: "storage", name: "창고", caste: "minor", task: "logistics", desc: "채집한 이파리와 꽃잎 임시 보관" },
  workshop: { id: "workshop", name: "작업실", caste: "media", task: "process", desc: "이파리를 자르고 세척하여 가공" },
  egg: { id: "egg", name: "알 방", caste: "gardener", task: "nursery", desc: "산란된 알을 보호하고 관리" },
  larva: { id: "larva", name: "애벌레 방", caste: "gardener", task: "nursery", desc: "애벌레에게 버섯을 먹여 양육" },
  pupa: { id: "pupa", name: "번데기 방", caste: "gardener", task: "nursery", desc: "번데기가 우화할 때까지 보호" },
  newborn: { id: "newborn", name: "신생 개미 방", caste: "gardener", task: "nursery", desc: "갓 태어난 개미가 외골격을 굳히는 곳" },
  princess: { id: "princess", name: "공주개미 방", caste: "gardener", task: "nursery", desc: "결혼비행을 앞둔 공주개미 대기실" },
  male: { id: "male", name: "수개미 방", caste: "gardener", task: "nursery", desc: "결혼비행을 앞둔 수개미 대기실" },
  fungus: { id: "fungus", name: "버섯 농장 방", caste: "gardener", task: "fungus", desc: "가공된 잎으로 공생 버섯 재배" },
  trash: { id: "trash", name: "쓰레기 방", caste: "minor", task: "trash", desc: "노쇠한 개미들이 시체와 폐기물 처리" },
  barracks: { id: "barracks", name: "병정 대기실", caste: "soldier", task: "guard", desc: "병정개미가 경계 및 출격을 대기" },
  empty: { id: "empty", name: "빈 방", caste: "none", task: "none", desc: "유휴 개미들이 휴식하는 다목적 공간" }
};

const CASTE_TASKS = {
  gardener: {
    label: "정원사개미",
    tasks: [
      { id: "fungus", name: "버섯 농장 운영" },
      { id: "nursery", name: "육아 및 왕실 돌봄" },
      { id: "sanitize", name: "농장 방역 및 온습도" }
    ]
  },
  minor: {
    label: "소형일개미",
    tasks: [
      { id: "forage_small", name: "작은 이파리 채집" },
      { id: "logistics", name: "창고 및 물류 운반" },
      { id: "trash", name: "쓰레기장 격리 관리" }
    ]
  },
  media: {
    label: "중형일개미",
    tasks: [
      { id: "forage_main", name: "주력 이파리 채집" },
      { id: "process", name: "작업실 잎 절단/세척" }
    ]
  },
  soldier: {
    label: "병정개미",
    tasks: [
      { id: "guard", name: "개미굴 입구 방어" },
      { id: "escort", name: "채집 대열 호위" }
    ]
  }
};
const INITIAL_COLONY = {
  day: 1,
  tickInDay: 0,
  season: "건기",
  temp: 25.0,
  humid: 92,
  leaves: 20,
  processedLeaves: 15,
  fungus: 30,
  trash: 0,
  ants: {
    queen: 1,
    gardener: 12,
    minor: 10,
    media: 6,
    soldier: 2,
    princess: 0,
    male: 0,
    egg: 8,
    larva: 6,
    pupa: 4,
    newborn: 2
  },
  allocations: {
    gardener: { fungus: 50, nursery: 30, sanitize: 20 },
    minor: { forage_small: 40, logistics: 40, trash: 20 },
    media: { forage_main: 50, process: 50 },
    soldier: { guard: 60, escort: 40 }
  },
  initialRooms: [
    { index: 1, type: "queen", stock: 0 },
    { index: 2, type: "larva", stock: 0 },
    { index: 5, type: "fungus", stock: 30 },
    { index: 6, type: "trash", stock: 0 }
  ]
};

const THREAT_EVENTS = {
  phorid_fly: {
    id: "phorid_fly",
    name: "기생 파리 습격",
    desc: "기생 파리가 채집 대열을 노립니다. 이파리 수확량이 줄고 일개미 일부가 희생됩니다."
  },
  army_ants: {
    id: "army_ants",
    name: "군대개미 침공",
    desc: "군대개미 무리가 굴 입구를 공격합니다. 파병할 병정개미 수를 결정하세요. 패배 시 왕국이 멸망합니다."
  },
  anteater: {
    id: "anteater",
    name: "개미핥기 출현",
    desc: "거대한 개미핥기가 굴을 파헤쳤습니다. 방 하나가 무너지고 다수의 개미가 희생됩니다."
  },
  parasitic_fungus: {
    id: "parasitic_fungus",
    name: "기생 곰팡이 발생",
    desc: "버섯 농장에 유해 곰팡이가 번졌습니다. 정원사개미들이 긴급 방역에 나서며 일부 희생됩니다."
  }
};


