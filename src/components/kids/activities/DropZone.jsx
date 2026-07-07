import React from 'react';
import { useDroppable } from '@dnd-kit/core';

// Generic drop target. Adds .drop-active while an apple hovers over it.
const DropZone = ({ id, className = '', style, children }) => {
    const { setNodeRef, isOver } = useDroppable({ id });

    return (
        <div ref={setNodeRef} className={`${className} ${isOver ? 'drop-active' : ''}`} style={style}>
            {children}
        </div>
    );
};

export default DropZone;
