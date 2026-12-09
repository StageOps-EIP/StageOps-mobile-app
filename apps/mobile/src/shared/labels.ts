import type { EquipmentKind, Module } from './types';

export const MODULE_LABEL: Record<Module, string> = {
  lighting: 'Lumière',
  audio: 'Son',
  stage: 'Plateau',
};

export const KIND_LABEL: Record<EquipmentKind, string> = {
  'moving-head': 'Lyre',
  fixed: 'Projecteur fixe',
  laser: 'Laser',
  microphone: 'Micro',
  wireless: 'Micro sans fil',
  console: 'Console',
  speaker: 'Enceinte',
  set: 'Décor',
  safety: 'Sécurité',
  rigging: 'Accroche',
  other: 'Autre',
};
