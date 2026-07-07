import React, { useState } from 'react';
import { DndContext, PointerSensor, KeyboardSensor, useSensor, useSensors } from '@dnd-kit/core';
import DropZone from './DropZone';
import DraggableApple from './DraggableApple';

// Farm subtraction: the basket starts full of golden apples; the student
// drags apples OUT onto the meadow, one by one. Same stage furniture as
// screen_1a (basket + slots), with the meadow as the drop target.
// config: { operandStart, operandDelta (negative), starsPerStep }
const SubtractionActivity = ({ config, onStep, onComplete }) => {
    const start = Math.max(1, Number(config?.operandStart) || 1);
    const toRemove = Math.max(1, Math.abs(Number(config?.operandDelta) || 1));
    const starsPerStep = Math.max(1, Number(config?.starsPerStep) || 1);

    const [removed, setRemoved] = useState([]);
    const [done, setDone] = useState(false);
    const basketIds = Array.from({ length: start }, (_, i) => `apple-${i}`);
    const inBasket = basketIds.filter(id => !removed.includes(id));

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor)
    );

    const moveApple = (id) => {
        if (done || removed.includes(id) || removed.length >= toRemove) return;
        const next = [...removed, id];
        setRemoved(next);
        onStep?.(starsPerStep, next.length);
        if (next.length === toRemove) {
            setDone(true);
            setTimeout(() => onComplete?.(), 1100);
        }
    };

    return (
        <DndContext sensors={sensors} onDragEnd={(e) => e.over?.id === 'meadow' && moveApple(e.active.id)}>
            {/* live counter */}
            <div style={{ position: 'absolute', left: '50%', top: 14, transform: 'translateX(-50%)', background: '#fff', borderRadius: 16, padding: '6px 16px', boxShadow: '0 6px 16px rgba(26,9,51,.18)', fontWeight: 800, fontSize: 22, color: '#1a0933', zIndex: 4, direction: 'ltr' }}>
                {start} − <span style={{ color: '#E3A44C' }}>{removed.length}</span> = {start - removed.length}
            </div>

            {/* basket full of apples (draggable) */}
            <div style={{ position: 'absolute', left: '50%', bottom: 18, transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, zIndex: 2 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', maxWidth: 230 }}>
                    {inBasket.map(id => (
                        <div key={id} className="nk-slot" style={{ border: 'none' }}>
                            <DraggableApple id={id} onActivate={moveApple} size={34} />
                        </div>
                    ))}
                </div>
                <div className="nk-basket" />
            </div>

            {/* meadow drop zone (grass, start side) */}
            <DropZone
                id="meadow"
                className="nk-slot"
                style={{
                    position: 'absolute', insetInlineStart: 16, bottom: 24, width: '38%', minWidth: 120, height: 96,
                    borderRadius: 20, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'center',
                    zIndex: 2,
                }}
            >
                {removed.map(id => (
                    <div key={id} className="nk-apple" style={{ width: 26, height: 26, cursor: 'default' }}>
                        <span className="nk-apple__shine" style={{ left: 5, top: 4, width: 6, height: 6 }} />
                    </div>
                ))}
            </DropZone>
        </DndContext>
    );
};

export default SubtractionActivity;
