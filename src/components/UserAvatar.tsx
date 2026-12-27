import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';

interface UserAvatarProps {
  avatarUrl?: string;
  name?: string;
  className?: string;
  iconClassName?: string;
  size?: number;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarUrl,
  name,
  className = 'h-5 w-5',
  iconClassName = 'h-4 w-4',
  size = 96,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={name ? `${name} avatar` : 'User avatar'}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} shrink-0 rounded-full object-cover border border-[#1e242b]/25`}
      />
    );
  }

  return <User className={`${iconClassName} shrink-0`} aria-hidden="true" />;
};
