// SPDX-FileCopyrightText: 2024 Daniel Greenheck
// SPDX-FileCopyrightText: 2026 Alexa Cristina (MapTheClouds)
// SPDX-License-Identifier: MIT
// The five presets of ez-tree 1.1.0 by Daniel Greenheck (MIT, license text in THIRD_PARTY.md), as data: only the fields
// that shape the geometry (bark and leaf textures, tints and the trellis left out).
import type { GeneratorOptions } from './generator.js';

type Preset = Pick<GeneratorOptions, 'seed' | 'type' | 'branch' | 'leaves'>;

export const PRESETS: Record<'ash_medium' | 'ash_small' | 'aspen_medium' | 'oak_medium' | 'oak_small', Preset> = {
  ash_medium: {seed:36330,type:'deciduous',branch:{levels:3,angle:{1:48,2:75,3:60},children:{0:7,1:4,2:3},force:{direction:{x:0,y:1,z:0},strength:-0.06},gnarliness:{0:0.03,1:0.25,2:0.2,3:0.09},length:{0:43.47,1:27.14,2:9.51,3:4.6},radius:{0:2,1:0.63,2:0.76,3:0.7},sections:{0:12,1:8,2:6,3:4},segments:{0:12,1:6,2:4,3:3},start:{1:0.23,2:0.33,3:0},taper:{0:0.7,1:0.7,2:0.7,3:0.7},twist:{0:0.09,1:-0.07,2:0,3:0}},leaves:{billboard:'double',angle:55,count:16,start:0,size:2.67,sizeVariance:0.72}},
  ash_small: {seed:26867,type:'deciduous',branch:{levels:2,angle:{1:48,2:75,3:60},children:{0:10,1:3,2:3},force:{direction:{x:0,y:1,z:0},strength:-0.02},gnarliness:{0:0.11,1:0.09,2:0.05,3:0.09},length:{0:23.87,1:18,2:5.59,3:4.6},radius:{0:0.81,1:0.56,2:0.76,3:0.7},sections:{0:12,1:10,2:10,3:10},segments:{0:8,1:6,2:4,3:3},start:{1:0.53,2:0.33,3:0},taper:{0:0.7,1:0.7,2:0.7,3:0.7},twist:{0:0.3,1:-0.07,2:0,3:0}},leaves:{billboard:'double',angle:55,count:30,start:0,size:2.05,sizeVariance:0.717}},
  aspen_medium: {seed:18020,type:'deciduous',branch:{levels:2,angle:{1:75,2:32,3:7},children:{0:10,1:3,2:3},force:{direction:{x:0,y:1,z:0},strength:0.0148},gnarliness:{0:0.05,1:0.12,2:0.12,3:0.02},length:{0:50,1:6.07,2:11.19,3:1},radius:{0:0.72,1:0.41,2:0.7,3:0.7},sections:{0:12,1:10,2:8,3:6},segments:{0:8,1:6,2:4,3:3},start:{1:0.59,2:0.35,3:0},taper:{0:0.37,1:0.13,2:0.7,3:0.7},twist:{0:0,1:0,2:0,3:0}},leaves:{billboard:'double',angle:30,count:11,start:0.124,size:2.5,sizeVariance:0.7}},
  oak_medium: {seed:35729,type:'deciduous',branch:{levels:3,angle:{1:54,2:58,3:32},children:{0:6,1:4,2:3},force:{direction:{x:0,y:1,z:0},strength:-0.01},gnarliness:{0:0,1:-0.1,2:-0.15,3:0.09},length:{0:37.24,1:11.08,2:12.39,3:7.16},radius:{0:1.41,1:0.9,2:0.69,3:1.19},sections:{0:8,1:6,2:3,3:1},segments:{0:7,1:5,2:3,3:3},start:{1:0.49,2:0.06,3:0.12},taper:{0:0.73,1:0.42,2:0.69,3:0.75},twist:{0:-0.23,1:0.42,2:0,3:0}},leaves:{billboard:'double',angle:42,count:18,start:0.16,size:2.5,sizeVariance:0.7}},
  oak_small: {seed:30895,type:'deciduous',branch:{levels:3,angle:{1:54,2:58,3:32},children:{0:4,1:2,2:3},force:{direction:{x:0,y:1,z:0},strength:-0.01},gnarliness:{0:0.07,1:-0.08,2:0.11,3:0.09},length:{0:28.08,1:4.55,2:9.78,3:7.16},radius:{0:1,1:1.02,2:0.69,3:1.19},sections:{0:16,1:9,2:8,3:1},segments:{0:7,1:5,2:3,3:3},start:{1:0.49,2:0.06,3:0.12},taper:{0:0.73,1:0.42,2:0.69,3:0.75},twist:{0:-0.23,1:0.42,2:0,3:0}},leaves:{billboard:'double',angle:42,count:14,start:0.16,size:1.38,sizeVariance:0.7}},
};
