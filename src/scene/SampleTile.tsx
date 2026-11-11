import { useRef } from 'react';
import type * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { animate } from 'animejs';

export function SampleTile() {
  const meshRef = useRef<THREE.Mesh>(null!);
  const isAnimatingRef = useRef(false);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();

    if (isAnimatingRef.current || !meshRef.current) return;
    isAnimatingRef.current = true;

    // Mutate meshRef.current imperatively via animejs to test R3F + animejs integration
    const currentPosY = meshRef.current.position.y;
    const currentRotY = meshRef.current.rotation.y;

    animate(meshRef.current.position, {
      y: [currentPosY, currentPosY + 0.8, currentPosY],
      duration: 600,
      ease: 'outBounce',
    });

    animate(meshRef.current.rotation, {
      y: currentRotY + Math.PI,
      duration: 600,
      ease: 'outCubic',
      onComplete: () => {
        isAnimatingRef.current = false;
      },
    });
  };

  return (
    <RoundedBox
      ref={meshRef}
      args={[1.2, 0.4, 1.2]}
      radius={0.08}
      smoothness={4}
      position={[0, 0, 0]}
      onClick={handleClick}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial color="#4f46e5" roughness={0.3} metalness={0.2} />
    </RoundedBox>
  );
}
