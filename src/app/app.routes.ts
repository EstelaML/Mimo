import {Routes} from '@angular/router';
import {authGuard, guestGuard} from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/login/login.component').then((m) => m.LoginComponent),
    title: 'Iniciar sesión — Mimo',
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/plants-list/plants-list.component').then(
        (m) => m.PlantsListComponent,
      ),
    title: 'Mis Plantas — Mimo',
  },
  {
    path: 'calendario',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/care-calendar/care-calendar.component').then(
        (m) => m.CareCalendarComponent,
      ),
    title: 'Calendario de Cuidados — Mimo',
  },
  {
    path: 'nueva',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/add-plant/add-plant.component').then(
        (m) => m.AddPlantComponent,
      ),
    title: 'Añadir Planta — Mimo',
  },
  {
    path: 'plantas/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/plant-detail/plant-detail.component').then(
        (m) => m.PlantDetailComponent,
      ),
    title: 'Ficha de Planta — Mimo',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
