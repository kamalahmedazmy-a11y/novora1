import React, { useState } from 'react';
import { DndContext, PointerSensor, KeyboardSensor, useSensor, useSensors } from '@dnd-kit/core';
import DropZone from './DropZone';
import DraggableApple from './DraggableApple';

// Positions of apples hanging in the tree canopy (from screen_1a's tree).
const TREE_SPOTS = [
    { left: 20, top: 44 }, { left: 78, top: 26 }, { left: 100, top: 78 },
    { left: 44, top: 90 }, { left: 66, top: 56 }, { left: 10, top: 70 },
    { left: 90, top: 44 }, { left: 34, top: 24 },
];

// Farm addition (reference screen_1a): golden apples hang in the tree; the
// student drags them one by one into the dashed slots above the basket.
// config: { operandStart, operandDelta, starsPerStep }
const AdditionActivity = ({ config, onStep, onComplete }) => {
    const start = Math.max(0, Number(config?.operandStart) || 0);
    const toAdd = Math.max(1, Number(config?.operandDelta) || 1);
    const starsPerStep = Math.max(1, Number(config?.starsPerStep) || 1);

    const [placed, setPlaced] = useState([]);
    const [done, setDone] = useState(false);
    const treeIds = Array.from({ length: toAdd }, (_, i) => `apple-${i}`);
    const onTree = treeIds.filter(id => !placed.includes(id));

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor)
    );

    const moveApple = (id) => {
        if (done || placed.includes(id)) return;
        const next = [...placed, id];
        setPlaced(next);
        onStep?.(starsPerStep, next.length);
        if (next.length === toAdd) {
            setDone(true);
            setTimeout(() => onComplete?.(), 1100);
        }
    };

    return (
        <DndContext sensors={sensors} onDragEnd={(e) => e.over?.id === 'basket-slots' && moveApple(e.active.id)}>
            {/* live counter */}
            <div style={{ position: 'absolute', left: '50%', top: 14, transform: 'translateX(-50%)', background: '#fff', borderRadius: 16, padding: '6px 16px', boxShadow: '0 6px 16px rgba(26,9,51,.18)', fontWeight: 800, fontSize: 22, color: '#1a0933', zIndex: 4, direction: 'ltr' }}>
                {start} + <span style={{ color: '#E3A44C' }}>{placed.length}</span> = {start + placed.length}
            </div>

            {/* apple tree (right side of the stage) */}
            <div style={{ position: 'absolute', right: 20, bottom: 112, width: 150, height: 170 }}>
                <div style={{ position: 'absolute', left: 64, bottom: 0, width: 20, height: 74, background: '#9C6B4A', borderRadius: 8 }} />
                <div style={{ position: 'absolute', left: 8, top: 24, width: 76, height: 76, borderRadius: '50%', background: 'oklch(0.72 0.1 142)' }} />
                <div style={{ position: 'absolute', left: 62, top: 8, width: 84, height: 84, borderRadius: '50%', background: 'oklch(0.76 0.1 138)' }} />
                <div style={{ position: 'absolute', left: 44, top: 48, width: 70, height: 66, borderRadius: '50%', background: 'oklch(0.72 0.1 142)' }} />
                {onTree.map((id) => {
                    const spot = TREE_SPOTS[treeIds.indexOf(id) % TREE_SPOTS.length];
                    return (
                        <DraggableApple
                            key={id}
                            id={id}
                            onActivate={moveApple}
                            style={{ position: 'absolute', left: spot.left, top: spot.top }}
                        />
                    );
                })}
            </div>

            {/* basket + drop slots */}
            <div style={{ position: 'absolute', left: '50%', bottom: 18, transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, zIndex: 2 }}>
                <DropZone id="basket-slots" style={{ display: 'flex', gap: 8 }}>
                    {Array.from({ length: toAdd }).map((_, i) => (
                        <div key={i} className={`nk-slot ${i >= placed.length ? '' : ''}`}>
                            {i < placed.length && (
                                <div className="nk-apple" style={{ width: 28, height: 28, cursor: 'default' }}>
                                    <span className="nk-apple__shine" style={{ left: 6, top: 4, width: 7, height: 7 }} />
                                </div>
                            )}
                        </div>
                    ))}
                </DropZone>
                <div className="nk-basket" />
            </div>
        </DndContext>
    );
};

export default AdditionActivity;
