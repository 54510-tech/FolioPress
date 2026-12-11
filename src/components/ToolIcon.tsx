import React from 'react';
import {
  FileEdit,
  FileImage,
  FileSpreadsheet,
  FileText,
  Images,
  Layers,
  Presentation,
  RotateCw,
  Scissors,
} from 'lucide-react';
import { ToolId } from '../types/tools';

export const ToolIcon: React.FC<{ toolId: ToolId; className?: string }> = ({
  toolId,
  className = 'h-5 w-5',
}) => {
  switch (toolId) {
    case 'edit-pdf':
      return <FileEdit className={className} />;
    case 'word-to-pdf':
    case 'pdf-to-word':
      return <FileText className={className} />;
    case 'excel-to-pdf':
    case 'pdf-to-excel':
      return <FileSpreadsheet className={className} />;
    case 'ppt-to-pdf':
    case 'pdf-to-ppt':
      return <Presentation className={className} />;
    case 'jpg-to-png':
    case 'png-to-jpg':
    case 'pdf-to-image':
      return <FileImage className={className} />;
    case 'images-to-pdf':
      return <Images className={className} />;
    case 'merge-pdf':
      return <Layers className={className} />;
    case 'split-pdf':
      return <Scissors className={className} />;
    case 'organize-pdf':
      return <RotateCw className={className} />;
    default:
      return <FileText className={className} />;
  }
};
