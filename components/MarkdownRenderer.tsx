import React from 'react';

interface MarkdownRendererProps {
  content: string;
}

const parseMarkdown = (text: string): string => {
  if (!text) return '';

  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
    
  // Bold: **text**
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Unordered lists: * item or - item
  html = html.replace(/^\s*[\*-]\s+(.*)/gm, '<li>$1</li>');
  
  // Wrap consecutive <li>'s in <ul>
  html = html.replace(/((<li>.*<\/li>\s*)+)/g, '<ul>$1</ul>');
  
  // Replace newlines with <br />, but not inside lists
  const parts = html.split(/(<ul>.*?<\/ul>)/g);
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i].startsWith('<ul>')) {
      parts[i] = parts[i].replace(/\n/g, '<br />');
    }
  }
  html = parts.join('');

  return html;
};


const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const htmlContent = parseMarkdown(content);
  return <div className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: htmlContent }} />;
};

export default MarkdownRenderer;
