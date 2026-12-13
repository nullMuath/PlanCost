import { AVATAR_COLOURS, initials, type Profile } from '../data/profiles';

export function Avatar({ profile, size = '' }: { profile: Pick<Profile, 'name' | 'colour'>; size?: '' | 'sm' | 'lg' }) {
  return (
    <span className={`avatar ${size}`} style={{ background: AVATAR_COLOURS[profile.colour % AVATAR_COLOURS.length] }} aria-hidden="true">
      {initials(profile.name)}
    </span>
  );
}
