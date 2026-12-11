export type DinoGroup =
  | 'carnivore'
  | 'sauropod'
  | 'ceratopsian'
  | 'armored'
  | 'hadrosaur'
  | 'bizarre';

export type BodyPlan =
  | 'theropod'
  | 'sauropod'
  | 'ceratopsian'
  | 'stegosaur'
  | 'ankylosaur'
  | 'pachycephalosaur'
  | 'hadrosaur'
  | 'potbelly';

export type BodyBulk = 'slender' | 'medium' | 'heavy' | 'massive' | 'compact';

export type NeckStyle =
  | 'short'
  | 'medium'
  | 'long'
  | 'very_long'
  | 'ultra_long'
  | 'steep_giraffe'
  | 'horizontal'
  | 'thick';

export type TailStyle =
  | 'tapered'
  | 'stiff_long'
  | 'whip_extra_long'
  | 'heavy'
  | 'thagomizer_4'
  | 'club'
  | 'short_compact'
  | 'feathered_fan'
  | 'sauropod_club'
  | 'bristle_tail'
  | 'ribbon_feathers'
  | 'striped_fluffy_tail';

export type HeadStyle =
  | 'boxy'
  | 'croc'
  | 'elongated'
  | 'narrow'
  | 'small_blunt'
  | 'domed_crest'
  | 'wide_vacuum'
  | 'beak_ceratopsian'
  | 'oversized_snout'
  | 'duck_bill'
  | 'parrot_beak'
  | 'ostrich_beak'
  | 'armored_wedge'
  | 'dome_head';

export type HeadFeature =
  | 'none'
  | 'brow_ridges'
  | 'bull_horns'
  | 'nose_and_brow_horns'
  | 'twin_rounded_crests'
  | 'ridged_snout'
  | 'pompadour_crest'
  | 'parrot_crest'
  | 'tricera_horns'
  | 'styraco_crown'
  | 'kosmo_hooks'
  | 'proto_frill'
  | 'pachyrhino_boss'
  | 'toro_giant_frill'
  | 'chasmo_heart_frill'
  | 'nasuto_bull_horns'
  | 'pachy_knobs'
  | 'stygi_crown_spikes'
  | 'micro_smooth_dome'
  | 'para_trombone'
  | 'corytho_helmet'
  | 'lambeo_hatchet'
  | 'single_skull_horn'
  | 'single_snout_crest'
  | 'bottle_opener_horn'
  | 'devil_frill_horns'
  | 'five_point_frill'
  | 'medusa_side_hooks'
  | 'dragon_flat_spikes'
  | 'unicorn_crest'
  | 'straight_spike_crest'
  | 'roman_nose_arch'
  | 'cassowary_crest'
  | 'buck_teeth';

export type BackFeature =
  | 'none'
  | 'semicircular_sail'
  | 'shark_fin_hip'
  | 'double_neck_spikes'
  | 'armor_studs'
  | 'kite_plates'
  | 'plates_to_spikes'
  | 'long_neck_plates'
  | 'ankylo_armor'
  | 'shoulder_spikes'
  | 'rectangular_sail'
  | 'tall_back_hump'
  | 'feathered'
  | 'high_spine_ridge'
  | 'low_back_sail'
  | 'flat_rect_plates'
  | 'pointed_plates'
  | 'giant_shoulder_spikes'
  | 'hip_shield_spikes'
  | 'bat_wings'
  | 'four_wings'
  | 'porcupine_quills';

export type ArmStyle =
  | 'tiny_two'
  | 'medium_three'
  | 'big_thumb_claw'
  | 'raptor_feathered'
  | 'long_scythe'
  | 'long_clawed'
  | 'thumb_spike'
  | 'quadruped'
  | 'quadruped_tall_front'
  | 'slender_runner';

export type FootClaw = 'normal' | 'sickle' | 'mega_sickle';

export type SkinPattern =
  | 'stripes'
  | 'spots'
  | 'bands'
  | 'mottled'
  | 'solid_shaded'
  | 'armor_rows'
  | 'feather_streaks';

export interface VisualConfig {
  bodyPlan: BodyPlan;
  scale: number;
  bodyBulk: BodyBulk;
  neckStyle: NeckStyle;
  tailStyle: TailStyle;
  headStyle: HeadStyle;
  headFeature: HeadFeature;
  backFeature: BackFeature;
  armStyle: ArmStyle;
  footClaw: FootClaw;
  pattern: SkinPattern;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bellyColor: string;
}

export interface Dinosaur {
  id: string;
  name: string;
  phonetic: string;
  group: DinoGroup;
  clue: string;
  fact: string;
  visualConfig: VisualConfig;
}

export const GROUP_META: Record<
  DinoGroup,
  { label: string; bg: string; text: string; border: string; summary: string }
> = {
  carnivore: {
    label: 'Carnivore',
    bg: '#7f1d1d',
    text: '#fecaca',
    border: '#f87171',
    summary: 'Sharp teeth and fast hunter legs',
  },
  sauropod: {
    label: 'Sauropod',
    bg: '#14532d',
    text: '#bbf7d0',
    border: '#4ade80',
    summary: 'Long neck and giant four-legged stance',
  },
  ceratopsian: {
    label: 'Ceratopsian',
    bg: '#78350f',
    text: '#fde68a',
    border: '#fbbf24',
    summary: 'Beak, horns, and armored neck frill',
  },
  armored: {
    label: 'Armored & Dome',
    bg: '#3b0764',
    text: '#e9d5ff',
    border: '#c084fc',
    summary: 'Plates, spikes, clubs, or hard head domes',
  },
  hadrosaur: {
    label: 'Hadrosaur',
    bg: '#0c4a6e',
    text: '#bae6fd',
    border: '#38bdf8',
    summary: 'Duck-billed plant-eater, many with crests',
  },
  bizarre: {
    label: 'Bizarre Dino',
    bg: '#831843',
    text: '#fbcfe8',
    border: '#f472b6',
    summary: 'Extra-unusual claws, sails, beaks, or crests',
  },
};

import { EXTRA_DINOSAURS_A } from './dinosaursExtraA';
import { EXTRA_DINOSAURS_B } from './dinosaursExtraB';

export const CORE_DINOSAURS: Dinosaur[] = [
  // =========================================================================
  // 1–12: CARNIVORES
  // =========================================================================
  {
    id: 'tyrannosaurus',
    name: 'Tyrannosaurus',
    phonetic: 'tie ranno saurus',
    group: 'carnivore',
    clue: 'Massive boxy head, huge jaws, tiny two-fingered arms.',
    fact: 'Tyrannosaurus had a bite strong enough to crunch right through solid bone!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 1.05,
      bodyBulk: 'heavy',
      neckStyle: 'thick',
      tailStyle: 'heavy',
      headStyle: 'boxy',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'tiny_two',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#b94a2c',
      secondaryColor: '#6d2515',
      accentColor: '#f59e0b',
      bellyColor: '#e8c49a',
    },
  },
  {
    id: 'velociraptor',
    name: 'Velociraptor',
    phonetic: 'vehlossa raptor',
    group: 'carnivore',
    clue: 'Sleek feathered body, long stiff tail, raised sickle toe claw.',
    fact: 'Velociraptor was covered in feathers and was only about the size of a big turkey!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.72,
      bodyBulk: 'slender',
      neckStyle: 'long',
      tailStyle: 'feathered_fan',
      headStyle: 'narrow',
      headFeature: 'none',
      backFeature: 'feathered',
      armStyle: 'raptor_feathered',
      footClaw: 'sickle',
      pattern: 'feather_streaks',
      primaryColor: '#c26d3a',
      secondaryColor: '#5c2c16',
      accentColor: '#fde047',
      bellyColor: '#f3dec2',
    },
  },
  {
    id: 'spinosaurus',
    name: 'Spinosaurus',
    phonetic: 'spyno saurus',
    group: 'carnivore',
    clue: 'Giant semicircular back sail and long crocodile snout.',
    fact: 'Spinosaurus loved the water and used its long snout to catch giant prehistoric fish!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 1.1,
      bodyBulk: 'heavy',
      neckStyle: 'long',
      tailStyle: 'heavy',
      headStyle: 'croc',
      headFeature: 'none',
      backFeature: 'semicircular_sail',
      armStyle: 'medium_three',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#2a7b6f',
      secondaryColor: '#13443d',
      accentColor: '#fb923c',
      bellyColor: '#c7e3d4',
    },
  },
  {
    id: 'allosaurus',
    name: 'Allosaurus',
    phonetic: 'allo saurus',
    group: 'carnivore',
    clue: 'Large predator with three-fingered hands and two short brow ridges.',
    fact: 'Allosaurus could open its jaws super wide like a lion to take giant bites!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.98,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'tapered',
      headStyle: 'elongated',
      headFeature: 'brow_ridges',
      backFeature: 'none',
      armStyle: 'medium_three',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#4c7a45',
      secondaryColor: '#264422',
      accentColor: '#f97316',
      bellyColor: '#d7e2b9',
    },
  },
  {
    id: 'carnotaurus',
    name: 'Carnotaurus',
    phonetic: 'carno taurus',
    group: 'carnivore',
    clue: 'Short bull-like horns above the eyes and ultra-tiny arms.',
    fact: 'Carnotaurus was a super-fast runner with two thick bull horns right over its eyes!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.94,
      bodyBulk: 'medium',
      neckStyle: 'thick',
      tailStyle: 'tapered',
      headStyle: 'small_blunt',
      headFeature: 'bull_horns',
      backFeature: 'none',
      armStyle: 'tiny_two',
      footClaw: 'normal',
      pattern: 'spots',
      primaryColor: '#9e3535',
      secondaryColor: '#4e1616',
      accentColor: '#fde68a',
      bellyColor: '#dfbeab',
    },
  },
  {
    id: 'ceratosaurus',
    name: 'Ceratosaurus',
    phonetic: 'serato saurus',
    group: 'carnivore',
    clue: 'Prominent nose horn plus two smaller brow horns.',
    fact: 'Ceratosaurus had a big blade-shaped horn on its nose and a row of small bumps down its back!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.92,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'tapered',
      headStyle: 'elongated',
      headFeature: 'nose_and_brow_horns',
      backFeature: 'none',
      armStyle: 'medium_three',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#a65e2e',
      secondaryColor: '#52290e',
      accentColor: '#ef4444',
      bellyColor: '#e8d0b3',
    },
  },
  {
    id: 'dilophosaurus',
    name: 'Dilophosaurus',
    phonetic: 'dye lofo saurus',
    group: 'carnivore',
    clue: 'Pair of thin rounded crests along the top of the skull.',
    fact: 'Dilophosaurus wore two bright rainbow-like crests on top of its head to show off!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.88,
      bodyBulk: 'slender',
      neckStyle: 'long',
      tailStyle: 'tapered',
      headStyle: 'narrow',
      headFeature: 'twin_rounded_crests',
      backFeature: 'none',
      armStyle: 'medium_three',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#2d7a78',
      secondaryColor: '#154443',
      accentColor: '#facc15',
      bellyColor: '#d0ece4',
    },
  },
  {
    id: 'baryonyx',
    name: 'Baryonyx',
    phonetic: 'barry onix',
    group: 'carnivore',
    clue: 'Long narrow snout and oversized curved thumb claw.',
    fact: 'Baryonyx hooked slippery fish out of rivers using its giant curved thumb claw!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.95,
      bodyBulk: 'medium',
      neckStyle: 'long',
      tailStyle: 'tapered',
      headStyle: 'croc',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'big_thumb_claw',
      footClaw: 'normal',
      pattern: 'mottled',
      primaryColor: '#3e6e8c',
      secondaryColor: '#1c3a4f',
      accentColor: '#fbbf24',
      bellyColor: '#cbe0ea',
    },
  },
  {
    id: 'giganotosaurus',
    name: 'Giganotosaurus',
    phonetic: 'jigga noto saurus',
    group: 'carnivore',
    clue: 'Huge elongated skull with ridged snout and three-fingered hands.',
    fact: 'Giganotosaurus was even longer than T. rex and hunted giant long-necked dinosaurs!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 1.08,
      bodyBulk: 'heavy',
      neckStyle: 'thick',
      tailStyle: 'heavy',
      headStyle: 'elongated',
      headFeature: 'ridged_snout',
      backFeature: 'none',
      armStyle: 'medium_three',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#5c6b42',
      secondaryColor: '#2d371e',
      accentColor: '#fb923c',
      bellyColor: '#d9dfc4',
    },
  },
  {
    id: 'utahraptor',
    name: 'Utahraptor',
    phonetic: 'yootah raptor',
    group: 'carnivore',
    clue: 'Heavy muscular raptor build with a massive sickle claw.',
    fact: 'Utahraptor was the biggest raptor of all, with toe claws as long as a ruler!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.9,
      bodyBulk: 'heavy',
      neckStyle: 'medium',
      tailStyle: 'feathered_fan',
      headStyle: 'elongated',
      headFeature: 'none',
      backFeature: 'feathered',
      armStyle: 'raptor_feathered',
      footClaw: 'mega_sickle',
      pattern: 'feather_streaks',
      primaryColor: '#8d5b3a',
      secondaryColor: '#412615',
      accentColor: '#38bdf8',
      bellyColor: '#e7d5c3',
    },
  },
  {
    id: 'coelophysis',
    name: 'Coelophysis',
    phonetic: 'seelo fye sis',
    group: 'carnivore',
    clue: 'Slender lightweight body with a long neck and narrow jaws.',
    fact: 'Coelophysis had hollow bird-like bones that made it super light and speedy!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.72,
      bodyBulk: 'slender',
      neckStyle: 'very_long',
      tailStyle: 'stiff_long',
      headStyle: 'narrow',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'slender_runner',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#b38336',
      secondaryColor: '#5c4114',
      accentColor: '#fde047',
      bellyColor: '#efe1c4',
    },
  },
  {
    id: 'compsognathus',
    name: 'Compsognathus',
    phonetic: 'comp sog naythus',
    group: 'carnivore',
    clue: 'Chicken-sized predator with long hind legs and whip tail.',
    fact: 'Compsognathus was tiny like a chicken and chased fast little lizards through the ferns!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.62,
      bodyBulk: 'slender',
      neckStyle: 'long',
      tailStyle: 'whip_extra_long',
      headStyle: 'narrow',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'slender_runner',
      footClaw: 'normal',
      pattern: 'spots',
      primaryColor: '#559648',
      secondaryColor: '#244d1d',
      accentColor: '#bef264',
      bellyColor: '#dcf0c8',
    },
  },

  // =========================================================================
  // 13–20: SAUROPODS
  // =========================================================================
  {
    id: 'brachiosaurus',
    name: 'Brachiosaurus',
    phonetic: 'bracky osaurus',
    group: 'sauropod',
    clue: 'Tall front legs, steep giraffe-like posture, domed head crest.',
    fact: 'Brachiosaurus stood tall like a giraffe so it could snack on leaves at the very top of trees!',
    visualConfig: {
      bodyPlan: 'sauropod',
      scale: 1.06,
      bodyBulk: 'heavy',
      neckStyle: 'steep_giraffe',
      tailStyle: 'tapered',
      headStyle: 'domed_crest',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'quadruped_tall_front',
      footClaw: 'normal',
      pattern: 'spots',
      primaryColor: '#4c8856',
      secondaryColor: '#234a2b',
      accentColor: '#fde047',
      bellyColor: '#cde2c7',
    },
  },
  {
    id: 'diplodocus',
    name: 'Diplodocus',
    phonetic: 'dip plodda kus',
    group: 'sauropod',
    clue: 'Low horizontal neck and extra-long whip-like tail.',
    fact: 'Diplodocus could crack its super-long whip tail faster than the speed of sound!',
    visualConfig: {
      bodyPlan: 'sauropod',
      scale: 1.04,
      bodyBulk: 'medium',
      neckStyle: 'horizontal',
      tailStyle: 'whip_extra_long',
      headStyle: 'narrow',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#5e7d5a',
      secondaryColor: '#2c4129',
      accentColor: '#a3e635',
      bellyColor: '#d4decb',
    },
  },
  {
    id: 'apatosaurus',
    name: 'Apatosaurus',
    phonetic: 'ahpatto saurus',
    group: 'sauropod',
    clue: 'Thick heavy neck and sturdy pillar-like legs.',
    fact: 'Apatosaurus had a super thick, muscular neck and legs as sturdy as giant tree trunks!',
    visualConfig: {
      bodyPlan: 'sauropod',
      scale: 1.04,
      bodyBulk: 'heavy',
      neckStyle: 'thick',
      tailStyle: 'whip_extra_long',
      headStyle: 'elongated',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'solid_shaded',
      primaryColor: '#6b6f5c',
      secondaryColor: '#36382c',
      accentColor: '#d9f99d',
      bellyColor: '#d3d5c6',
    },
  },
  {
    id: 'argentinosaurus',
    name: 'Argentinosaurus',
    phonetic: 'arjen teeno saurus',
    group: 'sauropod',
    clue: 'Colossal barrel-shaped body and towering neck.',
    fact: 'Argentinosaurus was one of the biggest animals ever to walk on Earth, heavier than ten elephants!',
    visualConfig: {
      bodyPlan: 'sauropod',
      scale: 1.12,
      bodyBulk: 'massive',
      neckStyle: 'very_long',
      tailStyle: 'heavy',
      headStyle: 'small_blunt',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'mottled',
      primaryColor: '#8d6c4c',
      secondaryColor: '#483420',
      accentColor: '#fbbf24',
      bellyColor: '#dfd1bd',
    },
  },
  {
    id: 'amargasaurus',
    name: 'Amargasaurus',
    phonetic: 'ahmarga saurus',
    group: 'sauropod',
    clue: 'Double row of tall spikes/sails down the neck and back.',
    fact: 'Amargasaurus grew two dramatic rows of tall spikes right down the back of its neck!',
    visualConfig: {
      bodyPlan: 'sauropod',
      scale: 0.92,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'tapered',
      headStyle: 'narrow',
      headFeature: 'none',
      backFeature: 'double_neck_spikes',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#378273',
      secondaryColor: '#164239',
      accentColor: '#fb7185',
      bellyColor: '#cce5df',
    },
  },
  {
    id: 'nigersaurus',
    name: 'Nigersaurus',
    phonetic: 'nyejer saurus',
    group: 'sauropod',
    clue: 'Wide, flat, vacuum-like mouth and shorter neck.',
    fact: 'Nigersaurus had 500 tiny teeth lined up across a wide flat mouth like a lawnmower!',
    visualConfig: {
      bodyPlan: 'sauropod',
      scale: 0.86,
      bodyBulk: 'compact',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'wide_vacuum',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'spots',
      primaryColor: '#a67b3c',
      secondaryColor: '#543b15',
      accentColor: '#fde047',
      bellyColor: '#eadbc0',
    },
  },
  {
    id: 'mamenchisaurus',
    name: 'Mamenchisaurus',
    phonetic: 'mahmen chee saurus',
    group: 'sauropod',
    clue: 'Record-setting neck taking up half of its body length.',
    fact: 'Mamenchisaurus had the longest neck of any dinosaur, longer than a whole school bus!',
    visualConfig: {
      bodyPlan: 'sauropod',
      scale: 1.05,
      bodyBulk: 'medium',
      neckStyle: 'ultra_long',
      tailStyle: 'tapered',
      headStyle: 'small_blunt',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#488578',
      secondaryColor: '#1e423b',
      accentColor: '#5eead4',
      bellyColor: '#cde4df',
    },
  },
  {
    id: 'saltasaurus',
    name: 'Saltasaurus',
    phonetic: 'salta saurus',
    group: 'sauropod',
    clue: 'Compact sauropod covered in bony armor studs along its back.',
    fact: 'Saltasaurus was a smaller long-neck dinosaur with bumpy bony armor studs protecting its back!',
    visualConfig: {
      bodyPlan: 'sauropod',
      scale: 0.88,
      bodyBulk: 'compact',
      neckStyle: 'medium',
      tailStyle: 'heavy',
      headStyle: 'small_blunt',
      headFeature: 'none',
      backFeature: 'armor_studs',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'armor_rows',
      primaryColor: '#777e48',
      secondaryColor: '#3b3f1e',
      accentColor: '#fde68a',
      bellyColor: '#dce0c3',
    },
  },

  // =========================================================================
  // 21–28: CERATOPSIANS
  // =========================================================================
  {
    id: 'triceratops',
    name: 'Triceratops',
    phonetic: 'try serra tops',
    group: 'ceratopsian',
    clue: 'Two long brow horns, one short nose horn, solid round frill.',
    fact: 'Triceratops means three-horned face, and its giant solid frill protected its neck!',
    visualConfig: {
      bodyPlan: 'ceratopsian',
      scale: 0.96,
      bodyBulk: 'heavy',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'beak_ceratopsian',
      headFeature: 'tricera_horns',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'mottled',
      primaryColor: '#7d6c45',
      secondaryColor: '#3f351e',
      accentColor: '#fbbf24',
      bellyColor: '#ddd4bd',
    },
  },
  {
    id: 'styracosaurus',
    name: 'Styracosaurus',
    phonetic: 'sty racko saurus',
    group: 'ceratopsian',
    clue: 'One huge nose horn and crown of long spikes radiating from the frill.',
    fact: 'Styracosaurus wore a dazzling spiky crown around its frill and one giant horn on its nose!',
    visualConfig: {
      bodyPlan: 'ceratopsian',
      scale: 0.92,
      bodyBulk: 'medium',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'beak_ceratopsian',
      headFeature: 'styraco_crown',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#b54a2b',
      secondaryColor: '#5c1f0e',
      accentColor: '#fde047',
      bellyColor: '#ebcbb8',
    },
  },
  {
    id: 'kosmoceratops',
    name: 'Kosmoceratops',
    phonetic: 'kozmo serra tops',
    group: 'ceratopsian',
    clue: 'Curved brow horns plus ten hooks curling forward over the frill.',
    fact: 'Kosmoceratops had fifteen horns and hooks on its head, including ten fancy curls along its frill!',
    visualConfig: {
      bodyPlan: 'ceratopsian',
      scale: 0.9,
      bodyBulk: 'medium',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'beak_ceratopsian',
      headFeature: 'kosmo_hooks',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#2e7d75',
      secondaryColor: '#13423d',
      accentColor: '#f59e0b',
      bellyColor: '#c9e4e0',
    },
  },
  {
    id: 'protoceratops',
    name: 'Protoceratops',
    phonetic: 'proto serra tops',
    group: 'ceratopsian',
    clue: 'Compact pig-sized body with a beak, frill, and no long brow horns.',
    fact: 'Protoceratops was a small hornless cousin of Triceratops that lived in sandy deserts!',
    visualConfig: {
      bodyPlan: 'ceratopsian',
      scale: 0.72,
      bodyBulk: 'compact',
      neckStyle: 'short',
      tailStyle: 'heavy',
      headStyle: 'beak_ceratopsian',
      headFeature: 'proto_frill',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'spots',
      primaryColor: '#c28f48',
      secondaryColor: '#66471b',
      accentColor: '#fef08a',
      bellyColor: '#efe1c8',
    },
  },
  {
    id: 'pachyrhinosaurus',
    name: 'Pachyrhinosaurus',
    phonetic: 'packy rhino saurus',
    group: 'ceratopsian',
    clue: 'Thick flattened bony boss on the nose instead of a sharp horn.',
    fact: 'Instead of a sharp nose horn, Pachyrhinosaurus had a giant bumpy battering-ram pad on its nose!',
    visualConfig: {
      bodyPlan: 'ceratopsian',
      scale: 0.94,
      bodyBulk: 'heavy',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'beak_ceratopsian',
      headFeature: 'pachyrhino_boss',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'mottled',
      primaryColor: '#4c758a',
      secondaryColor: '#203b49',
      accentColor: '#fbbf24',
      bellyColor: '#d0dfe6',
    },
  },
  {
    id: 'torosaurus',
    name: 'Torosaurus',
    phonetic: 'toro saurus',
    group: 'ceratopsian',
    clue: 'Enormous elongated frill with two large oval openings.',
    fact: 'Torosaurus grew one of the biggest skulls of any land animal ever, with huge windows in its frill!',
    visualConfig: {
      bodyPlan: 'ceratopsian',
      scale: 0.98,
      bodyBulk: 'heavy',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'beak_ceratopsian',
      headFeature: 'toro_giant_frill',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#8d5b42',
      secondaryColor: '#472a1c',
      accentColor: '#fb923c',
      bellyColor: '#e6d3c5',
    },
  },
  {
    id: 'chasmosaurus',
    name: 'Chasmosaurus',
    phonetic: 'kazmo saurus',
    group: 'ceratopsian',
    clue: 'Wide heart-shaped frill with short brow and nose horns.',
    fact: 'Chasmosaurus had a wide heart-shaped frill that probably flashed bright colors to scare predators!',
    visualConfig: {
      bodyPlan: 'ceratopsian',
      scale: 0.9,
      bodyBulk: 'medium',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'beak_ceratopsian',
      headFeature: 'chasmo_heart_frill',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'spots',
      primaryColor: '#4b864f',
      secondaryColor: '#214524',
      accentColor: '#facc15',
      bellyColor: '#cde4ce',
    },
  },
  {
    id: 'nasutoceratops',
    name: 'Nasutoceratops',
    phonetic: 'nah sooto serra tops',
    group: 'ceratopsian',
    clue: 'Oversized rounded snout with forward-curving bull-like horns.',
    fact: 'Nasutoceratops had a huge round nose and long horns that curved forward just like a bull!',
    visualConfig: {
      bodyPlan: 'ceratopsian',
      scale: 0.91,
      bodyBulk: 'medium',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'oversized_snout',
      headFeature: 'nasuto_bull_horns',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#9e6232',
      secondaryColor: '#4c2b11',
      accentColor: '#fef08a',
      bellyColor: '#e8d4bf',
    },
  },

  // =========================================================================
  // 29–36: ARMORED & DOME-HEADED
  // =========================================================================
  {
    id: 'stegosaurus',
    name: 'Stegosaurus',
    phonetic: 'stego saurus',
    group: 'armored',
    clue: 'Double row of tall kite-shaped back plates and four tail spikes.',
    fact: 'Stegosaurus had seventeen giant diamond-shaped plates along its back and four sharp tail spikes!',
    visualConfig: {
      bodyPlan: 'stegosaur',
      scale: 0.96,
      bodyBulk: 'heavy',
      neckStyle: 'medium',
      tailStyle: 'thagomizer_4',
      headStyle: 'small_blunt',
      headFeature: 'none',
      backFeature: 'kite_plates',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'solid_shaded',
      primaryColor: '#437c52',
      secondaryColor: '#1d4227',
      accentColor: '#f59e0b',
      bellyColor: '#c9e0ce',
    },
  },
  {
    id: 'ankylosaurus',
    name: 'Ankylosaurus',
    phonetic: 'ankye low saurus',
    group: 'armored',
    clue: 'Low armored tank body with a heavy bony tail club.',
    fact: 'Ankylosaurus was a walking tank with armor even on its eyelids and a smashing club on its tail!',
    visualConfig: {
      bodyPlan: 'ankylosaur',
      scale: 0.94,
      bodyBulk: 'heavy',
      neckStyle: 'short',
      tailStyle: 'club',
      headStyle: 'armored_wedge',
      headFeature: 'none',
      backFeature: 'ankylo_armor',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'armor_rows',
      primaryColor: '#7a6548',
      secondaryColor: '#3c301e',
      accentColor: '#fbbf24',
      bellyColor: '#d9ceb8',
    },
  },
  {
    id: 'kentrosaurus',
    name: 'Kentrosaurus',
    phonetic: 'kentro saurus',
    group: 'armored',
    clue: 'Narrow back plates transitioning into long spikes along hips and tail.',
    fact: 'Kentrosaurus had plates on its front half, sharp spikes on its back half, and spikes on its shoulders!',
    visualConfig: {
      bodyPlan: 'stegosaur',
      scale: 0.86,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'thagomizer_4',
      headStyle: 'small_blunt',
      headFeature: 'none',
      backFeature: 'plates_to_spikes',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#8d5336',
      secondaryColor: '#452414',
      accentColor: '#fde047',
      bellyColor: '#e2ccbe',
    },
  },
  {
    id: 'miragaia',
    name: 'Miragaia',
    phonetic: 'meera guyah',
    group: 'armored',
    clue: 'Very long neck lined with paired plates (long-necked stegosaur).',
    fact: 'Miragaia was a stegosaur with a super-long giraffe-like neck lined with bony plates!',
    visualConfig: {
      bodyPlan: 'stegosaur',
      scale: 0.92,
      bodyBulk: 'medium',
      neckStyle: 'very_long',
      tailStyle: 'thagomizer_4',
      headStyle: 'narrow',
      headFeature: 'none',
      backFeature: 'long_neck_plates',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#2d7a6f',
      secondaryColor: '#133d37',
      accentColor: '#facc15',
      bellyColor: '#cae5e0',
    },
  },
  {
    id: 'edmontonia',
    name: 'Edmontonia',
    phonetic: 'edmon tonia',
    group: 'armored',
    clue: 'Armored body with large forward-pointing shoulder spikes and no tail club.',
    fact: 'Edmontonia had no tail club, so it guarded itself with huge spiky blades sticking out from its shoulders!',
    visualConfig: {
      bodyPlan: 'ankylosaur',
      scale: 0.9,
      bodyBulk: 'heavy',
      neckStyle: 'short',
      tailStyle: 'tapered',
      headStyle: 'armored_wedge',
      headFeature: 'none',
      backFeature: 'shoulder_spikes',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'armor_rows',
      primaryColor: '#5a704c',
      secondaryColor: '#293721',
      accentColor: '#fb923c',
      bellyColor: '#d0dac7',
    },
  },
  {
    id: 'pachycephalosaurus',
    name: 'Pachycephalosaurus',
    phonetic: 'packy seffa low saurus',
    group: 'armored',
    clue: 'Thick rounded bowling-ball dome head ringed with small knobs.',
    fact: 'Pachycephalosaurus had a solid bone helmet on its head thicker than a bowling ball!',
    visualConfig: {
      bodyPlan: 'pachycephalosaur',
      scale: 0.86,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'stiff_long',
      headStyle: 'dome_head',
      headFeature: 'pachy_knobs',
      backFeature: 'none',
      armStyle: 'slender_runner',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#9c5b34',
      secondaryColor: '#4c2914',
      accentColor: '#fde047',
      bellyColor: '#e6d3c2',
    },
  },
  {
    id: 'stygimoloch',
    name: 'Stygimoloch',
    phonetic: 'stijji molock',
    group: 'armored',
    clue: 'High dome head surrounded by a crown of long backward spikes.',
    fact: 'Stygimoloch looked like a dragon with a high dome and long backward spikes around its head!',
    visualConfig: {
      bodyPlan: 'pachycephalosaur',
      scale: 0.8,
      bodyBulk: 'slender',
      neckStyle: 'medium',
      tailStyle: 'stiff_long',
      headStyle: 'dome_head',
      headFeature: 'stygi_crown_spikes',
      backFeature: 'none',
      armStyle: 'slender_runner',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#a63a3a',
      secondaryColor: '#511616',
      accentColor: '#fef08a',
      bellyColor: '#ebd0c9',
    },
  },
  {
    id: 'micropachycephalosaurus',
    name: 'Micropachycephalosaurus',
    phonetic: 'micro packy seffa low saurus',
    group: 'armored',
    clue: 'Tiny two-legged dome-headed dinosaur with the longest name.',
    fact: 'Even though Micropachycephalosaurus has the longest dinosaur name, it was only as big as a rabbit!',
    visualConfig: {
      bodyPlan: 'pachycephalosaur',
      scale: 0.65,
      bodyBulk: 'compact',
      neckStyle: 'short',
      tailStyle: 'stiff_long',
      headStyle: 'dome_head',
      headFeature: 'micro_smooth_dome',
      backFeature: 'none',
      armStyle: 'slender_runner',
      footClaw: 'normal',
      pattern: 'spots',
      primaryColor: '#6f599c',
      secondaryColor: '#362754',
      accentColor: '#f472b6',
      bellyColor: '#dfd7ec',
    },
  },

  // =========================================================================
  // 37–42: HADROSAURS
  // =========================================================================
  {
    id: 'parasaurolophus',
    name: 'Parasaurolophus',
    phonetic: 'parra soro lofus',
    group: 'hadrosaur',
    clue: 'Long curved trombone-like tube crest sweeping back from the head.',
    fact: 'Parasaurolophus blew air through its long hollow head tube to honk like a giant trombone!',
    visualConfig: {
      bodyPlan: 'hadrosaur',
      scale: 0.96,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'heavy',
      headStyle: 'duck_bill',
      headFeature: 'para_trombone',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#2d7f8c',
      secondaryColor: '#134048',
      accentColor: '#fb923c',
      bellyColor: '#cbe4e8',
    },
  },
  {
    id: 'corythosaurus',
    name: 'Corythosaurus',
    phonetic: 'coritho saurus',
    group: 'hadrosaur',
    clue: 'Tall rounded half-moon crest resembling a Corinthian helmet.',
    fact: 'Corythosaurus had a big rounded dinner-plate crest on its head that worked like a trumpet!',
    visualConfig: {
      bodyPlan: 'hadrosaur',
      scale: 0.94,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'heavy',
      headStyle: 'duck_bill',
      headFeature: 'corytho_helmet',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'spots',
      primaryColor: '#4c8256',
      secondaryColor: '#214228',
      accentColor: '#fde047',
      bellyColor: '#d0e6d2',
    },
  },
  {
    id: 'lambeosaurus',
    name: 'Lambeosaurus',
    phonetic: 'lambee osaurus',
    group: 'hadrosaur',
    clue: 'Hatchet-shaped head crest with a backward-pointing spike.',
    fact: 'Lambeosaurus wore a hollow hatchet-shaped crest with an extra spike sticking out the back!',
    visualConfig: {
      bodyPlan: 'hadrosaur',
      scale: 0.94,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'heavy',
      headStyle: 'duck_bill',
      headFeature: 'lambeo_hatchet',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#9c7838',
      secondaryColor: '#4c3815',
      accentColor: '#38bdf8',
      bellyColor: '#ebdec6',
    },
  },
  {
    id: 'edmontosaurus',
    name: 'Edmontosaurus',
    phonetic: 'edmonto saurus',
    group: 'hadrosaur',
    clue: 'Large duck-billed herbivore with a flat, crestless head.',
    fact: 'Edmontosaurus had a wide toothless duck bill in front and hundreds of grinding teeth in back!',
    visualConfig: {
      bodyPlan: 'hadrosaur',
      scale: 0.98,
      bodyBulk: 'heavy',
      neckStyle: 'medium',
      tailStyle: 'heavy',
      headStyle: 'duck_bill',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'mottled',
      primaryColor: '#6d7a47',
      secondaryColor: '#353e1e',
      accentColor: '#fde68a',
      bellyColor: '#dce2c8',
    },
  },
  {
    id: 'iguanodon',
    name: 'Iguanodon',
    phonetic: 'igwanna don',
    group: 'hadrosaur',
    clue: 'Bulky herbivore with a spiky conical thumb on each hand.',
    fact: 'Iguanodon had big sharp thumb spikes on each hand to defend itself and crack open tough fruit!',
    visualConfig: {
      bodyPlan: 'hadrosaur',
      scale: 0.95,
      bodyBulk: 'heavy',
      neckStyle: 'medium',
      tailStyle: 'heavy',
      headStyle: 'duck_bill',
      headFeature: 'none',
      backFeature: 'none',
      armStyle: 'thumb_spike',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#4a7a5c',
      secondaryColor: '#1f3e2b',
      accentColor: '#facc15',
      bellyColor: '#cce2d4',
    },
  },
  {
    id: 'ouranosaurus',
    name: 'Ouranosaurus',
    phonetic: 'oorano saurus',
    group: 'hadrosaur',
    clue: 'Duck-billed body topped with a tall rectangular spine sail.',
    fact: 'Ouranosaurus was a gentle duck-billed plant-eater with a tall boxy sail along its whole back!',
    visualConfig: {
      bodyPlan: 'hadrosaur',
      scale: 0.94,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'heavy',
      headStyle: 'duck_bill',
      headFeature: 'none',
      backFeature: 'rectangular_sail',
      armStyle: 'quadruped',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#b36b32',
      secondaryColor: '#593112',
      accentColor: '#fef08a',
      bellyColor: '#edd7c2',
    },
  },

  // =========================================================================
  // 43–48: BIZARRE DINOSAURS
  // =========================================================================
  {
    id: 'therizinosaurus',
    name: 'Therizinosaurus',
    phonetic: 'therri zyno saurus',
    group: 'bizarre',
    clue: 'Long neck, potbelly, and huge scythe-like claws.',
    fact: 'Therizinosaurus had the longest claws of any animal ever, and used them to pull down yummy branches!',
    visualConfig: {
      bodyPlan: 'potbelly',
      scale: 1.0,
      bodyBulk: 'heavy',
      neckStyle: 'very_long',
      tailStyle: 'short_compact',
      headStyle: 'ostrich_beak',
      headFeature: 'none',
      backFeature: 'feathered',
      armStyle: 'long_scythe',
      footClaw: 'normal',
      pattern: 'feather_streaks',
      primaryColor: '#6f4e7c',
      secondaryColor: '#36223e',
      accentColor: '#fde047',
      bellyColor: '#e2d4e8',
    },
  },
  {
    id: 'deinocheirus',
    name: 'Deinocheirus',
    phonetic: 'dino kyrus',
    group: 'bizarre',
    clue: 'Tall back hump, duck-like bill, and long clawed arms.',
    fact: 'Deinocheirus looked like a giant fuzzy camel-duck with arms longer than a grown-up is tall!',
    visualConfig: {
      bodyPlan: 'potbelly',
      scale: 1.02,
      bodyBulk: 'heavy',
      neckStyle: 'long',
      tailStyle: 'feathered_fan',
      headStyle: 'duck_bill',
      headFeature: 'none',
      backFeature: 'tall_back_hump',
      armStyle: 'long_clawed',
      footClaw: 'normal',
      pattern: 'feather_streaks',
      primaryColor: '#7a6345',
      secondaryColor: '#3c2e1c',
      accentColor: '#fb923c',
      bellyColor: '#e3d6c4',
    },
  },
  {
    id: 'concavenator',
    name: 'Concavenator',
    phonetic: 'konkay venator',
    group: 'bizarre',
    clue: 'Narrow shark-fin-like triangular hump over the hips.',
    fact: 'Concavenator had a pointy shark-fin hump sticking straight up over its hips!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.9,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'tapered',
      headStyle: 'elongated',
      headFeature: 'none',
      backFeature: 'shark_fin_hip',
      armStyle: 'medium_three',
      footClaw: 'normal',
      pattern: 'stripes',
      primaryColor: '#3c7a7e',
      secondaryColor: '#193d40',
      accentColor: '#f43f5e',
      bellyColor: '#cce5e6',
    },
  },
  {
    id: 'cryolophosaurus',
    name: 'Cryolophosaurus',
    phonetic: 'cryo lofo saurus',
    group: 'bizarre',
    clue: 'Forward-arching pompadour crest across the top of the head.',
    fact: 'Cryolophosaurus lived in icy Antarctica and wore a curly fan crest like a fancy hairdo!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.92,
      bodyBulk: 'medium',
      neckStyle: 'medium',
      tailStyle: 'tapered',
      headStyle: 'elongated',
      headFeature: 'pompadour_crest',
      backFeature: 'none',
      armStyle: 'medium_three',
      footClaw: 'normal',
      pattern: 'bands',
      primaryColor: '#3d6e96',
      secondaryColor: '#1a3852',
      accentColor: '#fde047',
      bellyColor: '#d0e2f0',
    },
  },
  {
    id: 'gallimimus',
    name: 'Gallimimus',
    phonetic: 'gal uh mymus',
    group: 'bizarre',
    clue: 'Ostrich-like body, long neck, toothless beak, fast running legs.',
    fact: 'Gallimimus ran like a giant prehistoric ostrich and could sprint faster than a cheetah!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.85,
      bodyBulk: 'slender',
      neckStyle: 'very_long',
      tailStyle: 'stiff_long',
      headStyle: 'ostrich_beak',
      headFeature: 'none',
      backFeature: 'feathered',
      armStyle: 'slender_runner',
      footClaw: 'normal',
      pattern: 'feather_streaks',
      primaryColor: '#b8833e',
      secondaryColor: '#5e3f16',
      accentColor: '#fef08a',
      bellyColor: '#f0e2c8',
    },
  },
  {
    id: 'oviraptor',
    name: 'Oviraptor',
    phonetic: 'ovi raptor',
    group: 'bizarre',
    clue: 'Toothless parrot beak, rounded head crest, and feathered arms.',
    fact: 'Oviraptor was a caring feathered parent that sat on its nest to keep its eggs warm!',
    visualConfig: {
      bodyPlan: 'theropod',
      scale: 0.76,
      bodyBulk: 'slender',
      neckStyle: 'long',
      tailStyle: 'feathered_fan',
      headStyle: 'parrot_beak',
      headFeature: 'parrot_crest',
      backFeature: 'feathered',
      armStyle: 'raptor_feathered',
      footClaw: 'normal',
      pattern: 'feather_streaks',
      primaryColor: '#a64d79',
      secondaryColor: '#521f38',
      accentColor: '#fbbf24',
      bellyColor: '#edd0de',
    },
  },
];

export const DINOSAURS: Dinosaur[] = [
  ...CORE_DINOSAURS,
  ...EXTRA_DINOSAURS_A,
  ...EXTRA_DINOSAURS_B,
];
