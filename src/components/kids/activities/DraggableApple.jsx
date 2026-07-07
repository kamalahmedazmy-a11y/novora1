import React from 'react';
import { useDraggable } from '@dnd-kit/core';

// A golden apple (exact gradient/shine/leaf from screen_1a). Draggable via
// dnd-kit; also activatable by plain tap / Enter (it's a real <button>) so
// keyboard and motor-impaired users can play without a drag gesture.
const DraggableApple = ({ id, onActivate, disabled, label, size = 38, style }) => {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, disabled });

    const dragStyle = transform
        ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: isDragging ? 30 : 1 }
        : undefined;

    return (
        <button
            type="button"
            ref={setNodeRef}
            className="nk-apple"
            style={{ width: size, height: size, ...style, ...dragStyle }}
            aria-label={label}
            disabled={disabled}
            onClick={() => !disabled && onActivate?.(id)}
            {...listeners}
            {...attributes}
        >
            <span className="nk-apple__shine" />
            <span className="nk-apple__leaf" />
        </button>
    );
};

export default DraggableApple;
