
import React from 'react';

interface InputCardProps {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}

const InputCard: React.FC<InputCardProps> = ({ title, icon, children }) => {
  return (
    <div className="bg-white rounded-xl shadow-md overflow-hidden ring-1 ring-slate-200">
      <div className="p-6">
        <div className="flex items-center mb-4">
          <div className="flex-shrink-0 bg-blue-500 text-white rounded-lg p-2 mr-4">
            {icon}
          </div>
          <h2 className="text-xl font-bold text-slate-800">{title}</h2>
        </div>
        <div className="space-y-4">{children}</div>
      </div>
    </div>
  );
};

export default InputCard;
