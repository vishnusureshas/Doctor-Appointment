import { useDispatch, useSelector } from 'react-redux';

// Convenience hooks (plain JavaScript project — no typed createSlice generics).
export const useAppDispatch = () => useDispatch();
export const useAppSelector = useSelector;
