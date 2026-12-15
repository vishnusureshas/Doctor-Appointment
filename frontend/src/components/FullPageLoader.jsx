import LoadingScreen from './LoadingScreen';

// Boot/session guard loader. Kept as a thin alias so guards can stay unchanged.
export default function FullPageLoader({
  label = 'Preparing your workspace',
  subtitle = 'Restoring your secure session…',
}) {
  return <LoadingScreen title={label} subtitle={subtitle} />;
}
