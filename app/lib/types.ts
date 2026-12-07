
export type Point3D = {
  x: number;
  y: number;
  z: number;
};

export type DetectionStatus =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'detecting'
  | 'detected'
  | 'demo'
  | 'error';

export type SignatureStyle = 'flow' | 'contour' | 'orbit' | 'minimal';

export type SignatureOptions = {
  style: SignatureStyle;
  color: string;
  strokeWidth: number;
  scale: number;
  rotation: number;
  transparent: boolean;
};

export type SignatureGraphic = {
  id: string;
  createdAt: string;
  style: SignatureStyle;
  color: string;
  strokeWidth: number;
  scale: number;
  rotation: number;
  transparent: boolean;
  simulated: boolean;
  svg: string;
};

