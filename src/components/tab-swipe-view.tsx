import { usePathname, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, useWindowDimensions, View } from 'react-native';
import type { ReactNode } from 'react';
import { COLORS } from '../lib/ui';

const TAB_PATHS = ['/', '/planner', '/events', '/notes', '/inbox', '/settings'];
const SWIPE_THRESHOLD = 72;

function getTabPath(pathname: string) {
  const routeSegments = pathname.split('/').filter((segment) => segment && !segment.startsWith('('));
  const lastSegment = routeSegments[routeSegments.length - 1];
  return !lastSegment || lastSegment === 'index' ? '/' : `/${lastSegment}`;
}

export function TabSwipeView({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const translateX = useRef(new Animated.Value(0)).current;
  const screenWidth = Math.max(width, 1);

  useEffect(() => {
    translateX.setValue(0);
  }, [pathname, translateX]);

  const panResponder = useMemo(
    () => {
      const currentIndex = TAB_PATHS.indexOf(getTabPath(pathname));
      return PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => {
          const nextIndex = currentIndex + (gesture.dx < 0 ? 1 : -1);
          return (
            Boolean(TAB_PATHS[nextIndex]) &&
            Math.abs(gesture.dx) > 18 &&
            Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4
          );
        },
        onPanResponderGrant: () => translateX.stopAnimation(),
        onPanResponderMove: (_event, gesture) => {
          translateX.setValue(Math.max(-screenWidth, Math.min(screenWidth, gesture.dx)));
        },
        onPanResponderRelease: (_event, gesture) => {
          const nextIndex = currentIndex + (gesture.dx < 0 ? 1 : -1);
          const nextPath = TAB_PATHS[nextIndex];
          if (Math.abs(gesture.dx) >= SWIPE_THRESHOLD && nextPath) {
            const direction = gesture.dx < 0 ? -1 : 1;
            Animated.timing(translateX, {
              toValue: direction * screenWidth,
              duration: 190,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (finished) router.navigate(nextPath);
            });
            return;
          }
          Animated.spring(translateX, {
            toValue: 0,
            speed: 20,
            bounciness: 5,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateX, {
            toValue: 0,
            speed: 20,
            bounciness: 5,
            useNativeDriver: true,
          }).start();
        },
      });
    },
    [pathname, router, screenWidth, translateX],
  );

  const opacity = translateX.interpolate({
    inputRange: [-screenWidth, 0, screenWidth],
    outputRange: [0.9, 1, 0.9],
    extrapolate: 'clamp',
  });

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }} {...panResponder.panHandlers}>
      <Animated.View style={{ flex: 1, opacity, transform: [{ translateX }] }}>
        {children}
      </Animated.View>
    </View>
  );
}
